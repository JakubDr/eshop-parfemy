"""Anonymní košík. V prohlížeči zůstává jen náhodné HttpOnly cookie."""
import hashlib
import secrets
from collections import defaultdict, deque
from datetime import timedelta
from threading import Lock
from time import monotonic

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..limits import klient, povoleno
from ..models import Kategorie, KosikHosta, Parfem, PolozkaKosiku, Uzivatel, Znacka
from ..schemas import CartItemAddRequest, CartItemPatchRequest, CartOut
from ..security import get_current_user
from ..timeutil import utc_now_naive
from .cart import get_cart as ucetni_kosik, _kosik_nebo_vytvor, _kosik_out, _parfem, souhrn


def ochrana(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if request.method != "GET" and request.headers.get("x-velora") != "1":
        raise HTTPException(403, "Požadavek nebyl povolen.")


router = APIRouter(prefix="/guest", dependencies=[Depends(ochrana)])
_COOKIE = "velora_host"
_zamek = Lock()
_pokusy = defaultdict(deque)


def limit(db: Session, request: Request, akce: str, maximum: int):
    # Sdílený limit na úspěšné zápisy. Původní místní limit zahrnuje
    # i pokusy ukončené rollbackem, který nesmí uvolnit zámek košíku předčasně.
    if not povoleno(db, akce, klient(request), maximum):
        raise HTTPException(429, "Příliš mnoho pokusů. Zkuste to za 15 minut.")
    now = monotonic()
    with _zamek:
        key = (request.client.host if request.client else "", akce)
        for k in list(_pokusy):
            if not _pokusy[k] or _pokusy[k][-1] <= now - 900:
                del _pokusy[k]
        rada = _pokusy[key]
        while rada and rada[0] <= now - 900:
            rada.popleft()
        if len(rada) >= maximum:
            raise HTTPException(429, "Příliš mnoho pokusů. Zkuste to za 15 minut.")
        rada.append(now)


def otisk(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def potvrdit(request: Request, response: Response, oid: int, klic: str):
    # Pro každý nákup samostatné tajemství, posílané pouze na jeho detail.
    # Stejný košík + stejný idempotentní požadavek obnoví ztracenou odpověď.
    token = otisk(klic + ":" + request.cookies[_COOKIE])
    response.set_cookie("velora_doklad", token, max_age=3600,
                        path=f"/api/guest/orders/{oid}", httponly=True,
                        secure=request.url.scheme == "https", samesite="strict")
    return otisk(token)


def najdi(request: Request, db: Session, lock=True):
    token = request.cookies.get(_COOKIE)
    if not token:
        return None
    stmt = select(KosikHosta).where(KosikHosta.otisk == otisk(token),
                                   KosikHosta.platnost > utc_now_naive())
    return db.scalar(stmt.with_for_update() if lock else stmt)


def obsah(db: Session, kosik: KosikHosta | None):
    if not kosik or not kosik.obsah:
        return souhrn(db, [])
    pocty = {int(k): v for k, v in kosik.obsah.items()}
    return souhrn(db, db.execute(
        select(Parfem.parfem_id.label("polozka_kosiku_id"), Parfem.parfem_id, Parfem.nazev,
               Znacka.nazev.label("znacka_nazev"), Kategorie.nazev.label("kategorie_nazev"),
               Parfem.koncentrace, Parfem.objem_ml, Parfem.cena,
               case(pocty, value=Parfem.parfem_id).label("pocet"), Parfem.skladem)
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(Parfem.parfem_id.in_(pocty)).order_by(Parfem.parfem_id)
    ).all())


@router.get("/cart", response_model=CartOut)
def get_cart(request: Request, db: Session = Depends(get_db)):
    return obsah(db, najdi(request, db, False))


def uloz(db, kosik, pid, pocet):
    data = kosik.obsah.copy()
    if pocet:
        produkt = _parfem(db, pid)
        if pocet > min(produkt.skladem, 100):
            raise HTTPException(409, f"Do košíku můžete vložit nejvýše {min(produkt.skladem, 100)} ks.")
        data[str(pid)] = pocet
    else:
        data.pop(str(pid), None)
    kosik.obsah = data
    db.commit()
    return obsah(db, kosik)


@router.post("/cart/items", response_model=CartOut)
def add(request: Request, response: Response, payload: CartItemAddRequest, db: Session = Depends(get_db)):
    kosik = najdi(request, db)
    if not kosik:
        limit(db, request, "kosik", 60)
        token = secrets.token_urlsafe(32)
        kosik = KosikHosta(otisk=otisk(token), obsah={}, platnost=utc_now_naive() + timedelta(days=7))
        db.add(kosik)
        response.set_cookie(_COOKIE, token, max_age=604800, path="/api/guest",
                            httponly=True, secure=request.url.scheme == "https", samesite="strict")
    return uloz(db, kosik, payload.parfem_id, kosik.obsah.get(str(payload.parfem_id), 0) + payload.pocet)


@router.patch("/cart/items/{pid}", response_model=CartOut)
def edit(request: Request, pid: int, payload: CartItemPatchRequest, db: Session = Depends(get_db)):
    kosik = najdi(request, db)
    if not kosik or str(pid) not in kosik.obsah:
        raise HTTPException(404, "Položka v košíku chybí.")
    return uloz(db, kosik, pid, payload.pocet)


@router.delete("/cart/items/{pid}", response_model=CartOut)
def remove(request: Request, pid: int, db: Session = Depends(get_db)):
    kosik = najdi(request, db)
    return uloz(db, kosik, pid, 0) if kosik else souhrn(db, [])


@router.post("/merge", response_model=CartOut)
def merge(request: Request, user: Uzivatel = Depends(get_current_user), db: Session = Depends(get_db)):
    host = najdi(request, db)
    if not host or not host.obsah:
        return ucetni_kosik(user, db)
    kosik = _kosik_nebo_vytvor(db, user)
    radky = {p.parfem_id: p for p in db.scalars(select(PolozkaKosiku)
             .where(PolozkaKosiku.kosik_id == kosik.kosik_id).with_for_update())}
    for k, pocet in host.obsah.items():
        pid = int(k)
        _parfem(db, pid)
        if pid in radky:
            if radky[pid].pocet + pocet > 65535:
                raise HTTPException(409, "Snižte počet kusů před sloučením košíků.")
            radky[pid].pocet += pocet
        else:
            db.add(PolozkaKosiku(kosik_id=kosik.kosik_id, parfem_id=pid, pocet=pocet))
    # I při poklesu zásob zachováme všechny kusy, objednání hlídá checkout.
    host.obsah = {}
    kosik.posledni_zmena = utc_now_naive()
    db.commit()
    return _kosik_out(db, kosik)
