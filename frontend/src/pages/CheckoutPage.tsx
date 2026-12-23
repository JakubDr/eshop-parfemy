import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, czk, createOrder, fetchMyOrder, fetchMyOrders, fetchShipping, novyIdempotencyKlic } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { KontaktniPole, overKontakt, Vydejna } from "../components/CheckoutFields";
import type { KontaktNakupu } from "../types";
import { odhadDodani } from "../cz";
import { LoadingBox } from "../components/Status";
import ProductImage from "../components/ProductImage";
import { ZEME_PSC_PETIMISTNE, chybyZAdresy, validujAdresu, type ChybyPoli } from "../validation";
import { METODA_PLATBY_LABEL, type MetodaPlatby, type ShippingMethod } from "../types";

const PLATBY = Object.keys(METODA_PLATBY_LABEL) as MetodaPlatby[];

/** Popisy voleb platby – poctivě říkají, co se v demu skutečně děje. */
const PLATBY_POPIS: Record<MetodaPlatby, string> = {
  platebni_karta: "Údaje z karty nezadáváte.",
  bankovni_prevod: "Žádné peníze neposílejte.",
  dobirka: "Platba při převzetí zásilky.",
  hotovost: "Platba v hotovosti při osobním předání.",
};

const ADRESA_PORADI = ["ulice", "mesto", "psc", "zeme"] as const;
type AdresaPole = (typeof ADRESA_PORADI)[number];

const KROKY = [
  { id: 1, nazev: "Košík", popis: "Zboží a počty" },
  { id: 2, nazev: "Dodací údaje", popis: "Kam zboží doručíme" },
  { id: 3, nazev: "Doprava a platba", popis: "Jak doručíme a zaplatíte" },
  { id: 4, nazev: "Rekapitulace", popis: "Zkontrolovat a odeslat" },
] as const;
type KrokId = (typeof KROKY)[number]["id"];

/**
 * Nákupní proces jako krokový wizard (fáze 8A): Košík → Dodací údaje →
 * Doprava a platba → Rekapitulace. Hodnoty žijí v tomto komponentu, takže
 * návrat jakýkoli krok nic neztratí. Povinná validace se dá přeskočit jen
 * po jejím splnění; rozhodující slovo má vždy backend (422/409).
 * Idempotency klíč se generuje jednou na montáž – opakované odeslání
 * (po chybě či výpadku sítě) vrátí tutéž objednávku, ne duplikát.
 */
export default function CheckoutPage() {
  const { status, user } = useAuth();
  const host = status === "anon";
  const [kontakt, setKontakt] = useState<KontaktNakupu>({
    jmeno: user?.jmeno ?? "", prijmeni: user?.prijmeni ?? "",
    telefon: user?.telefon ?? "", email: user?.email ?? "",
  });
  const [vyzvednuti, setVyzvednuti] = useState(false);
  const [mistoId, setMistoId] = useState("");
  const { cart, loading, busy, clear } = useCart();
  const navigate = useNavigate();

  const [krok, setKrok] = useState<KrokId>(1);
  const [overenyMax, setOverenyMax] = useState<KrokId>(1); // nejvyšší ověřený krok
  const [shipping, setShipping] = useState<ShippingMethod[] | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [dopravaId, setDopravaId] = useState<number | null>(null);
  const [platba, setPlatba] = useState<MetodaPlatby>("platebni_karta");
  const [adresa, setAdresa] = useState({ ulice: "", mesto: "", psc: "", zeme: "CZ" });
  const adresaUpravena = useRef(false);
  const [predvyplneno, setPredvyplneno] = useState(false);
  const petimistne = ZEME_PSC_PETIMISTNE.has(adresa.zeme.trim().toUpperCase());
  const [poznamka, setPoznamka] = useState("");
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [platbaZmenena, setPlatbaZmenena] = useState<string | null>(null);
  const [fokusPole, setFokusPole] = useState<string | null>(null);

  const klic = useMemo(() => novyIdempotencyKlic(), []);
  const nadpisRef = useRef<HTMLHeadingElement | null>(null);
  const refs = useRef({
    ulice: null as HTMLInputElement | null,
    mesto: null as HTMLInputElement | null,
    psc: null as HTMLInputElement | null,
    zeme: null as HTMLInputElement | null,
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchShippingSafe(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (status !== "authed") return;
    const controller = new AbortController();
    const { signal } = controller;
    async function predvyplnit() {
      const [posledni] = await fetchMyOrders(signal);
      if (!posledni || signal.aborted || adresaUpravena.current) return;
      const o = await fetchMyOrder(posledni.objednavka_id, signal);
      if (signal.aborted || o.misto || adresaUpravena.current) return;
      setAdresa({
        ulice: o.dorucovaci_ulice, mesto: o.dorucovaci_mesto,
        psc: o.dorucovaci_psc, zeme: o.dorucovaci_zeme,
      });
      setChyby({});
      setPredvyplneno(true);
    }
    // Nedostupná historie nesmí blokovat ruční zadání.
    void predvyplnit().catch(() => {});
    return () => controller.abort();
  }, [status]);

  // Po změně kroku posuneme pozornost na nadpis kroku (klávesnice i čtečky).
  useEffect(() => {
    nadpisRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [krok]);

  // Návrat na krok 2 po chybě z backendu – fokus na první chybné pole.
  useEffect(() => {
    if (krok === 2 && fokusPole) {
      document.getElementById("co-" + fokusPole)?.focus();
      setFokusPole(null);
    }
  }, [krok, fokusPole]);

  async function fetchShippingSafe(signal: AbortSignal) {
    try {
      const res = await fetchShipping(signal);
      setShipping(res);
    } catch (e) {
      if (signal.aborted) return; // odchozí stránka – nejde o chybu uživatele
      setShippingError(
        e instanceof Error ? e.message : "Způsoby dopravy se nepodařilo načíst.",
      );
    }
  }


  if (loading && cart.polozky.length === 0) return <LoadingBox text="Připravuji dokončení nákupu…" />;

  if (cart.polozky.length === 0) {
    return (
      <div className="gate">
        <h1>Košík je prázdný</h1>
        <p>Není co kupovat – vraťte se do katalogu a něco si vyberte.</p>
        <Link to="/" className="btn btn--gold">
          Do katalogu
        </Link>
      </div>
    );
  }

  const moznosti = shipping?.filter(s => Boolean(s.mista.length) === vyzvednuti);
  const doprava = moznosti?.find(s => s.doprava_id === dopravaId) ?? moznosti?.[0];
  const misto = doprava?.mista.find(m => m.id === mistoId);
  const cil = misto ? { ...misto, zeme: "CZ" } : adresa;
  const celkem = doprava ? cart.celkem_s_dopravou?.[doprava.doprava_id] : undefined;
  const dobirkaPodporovana = doprava?.dobirka ?? false;
  const zasobaZmenena = cart.polozky.filter((p) => p.pocet > p.skladem);

  const set = (key: AdresaPole) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const hodnota = e.target.value;
    adresaUpravena.current = true;
    setPredvyplneno(false);
    setOverenyMax(2);
    setAdresa((a) => ({ ...a, [key]: hodnota }));
    // Opravovaná pole okamžitě zbavíme neaktuální chyby.
    setChyby((c) => {
      const next = { ...c };
      delete next[key];
      if (key === "zeme") delete next.psc;
      return next;
    });
  };

  const jdiNa = (cil: KrokId) => {
    setKrok(cil);
    setOverenyMax((m) => (cil > m ? cil : m));
  };

  /** Ověří adresu. Vrací chyby nebo null; fokusuje první chybné pole (pokud fokusAno). */
  const overeniAdresa = (fokusAno = true): ChybyPoli | null => {
    const kontaktChyby = overKontakt(kontakt, vyzvednuti);
    const vysledek = { ...kontaktChyby, ...(vyzvednuti ? {} : validujAdresu(adresa)) };
    setChyby(vysledek);
    const pole = Object.keys(kontaktChyby)[0];
    if (pole) {
      if (fokusAno) document.getElementById("co-" + pole)?.focus();
      return vysledek;
    }
    const prvni = ADRESA_PORADI.find((pole) => vysledek[pole]);
    if (prvni) {
      if (fokusAno) refs.current[prvni]?.focus();
      return vysledek;
    }
    return null;
  };

  const vyberDopravu = (s: ShippingMethod) => {
    setDopravaId(s.doprava_id);
    setOverenyMax(3);
    setMistoId("");
    setSubmitError(null);
    if (platba === "hotovost" && !s.nazev.toLowerCase().includes("osobní odběr")) {
      setPlatba("platebni_karta");
      setPlatbaZmenena("Hotovost lze zvolit jen při osobním odběru. Vybrali jsme platbu kartou.");
    } else if (!s.dobirka && platba === "dobirka") {
      setPlatba("platebni_karta");
      setPlatbaZmenena(
        "Zvolený způsob dopravy neumožňuje dobírku – platbu jsme přepnuli na platební kartu. Změnit ji můžete níže."
      );
    } else {
      setPlatbaZmenena(null);
    }
  };

  const pokracovat = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (krok === 1) {
      if (host && cart.pocet_polozek > 10) {
        setSubmitError("Bez registrace lze koupit nejvýše 10 kusů. Upravte košík nebo se přihlaste.");
        return;
      }
      if (zasobaZmenena.length > 0) {
        setSubmitError(
          "Některé zboží má mezitím menší zásobu, než máte v košíku. Počty upravte v košíku, jinak objednávku nepošleme."
        );
        return;
      }
      jdiNa(2);
      return;
    }
    if (krok === 2) {
      if (overeniAdresa() === null) jdiNa(3);
      return;
    }
    if (krok === 3) {
      if (vyzvednuti && !misto) {
        setSubmitError("Vyberte prosím konkrétní místo vyzvednutí.");
        document.getElementById("co-vydejna")?.focus();
        return;
      }
      if (!doprava || celkem === undefined || (vyzvednuti && !misto)) {
        setSubmitError("Vyberte prosím způsob dopravy, ať můžeme spočítat celkovou částku.");
        return;
      }
      jdiNa(4);
    }
  };

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return; // zamezit dvojím odeslání
    // Ujistíme se, že cesty zpět nic nerozhodily – adresa i kombinace musí sedět.
    const vysledek = overeniAdresa(false);
    if (vysledek) {
      setKrok(2);
      setFokusPole(ADRESA_PORADI.find((pole) => vysledek[pole]) ?? "ulice");
      return;
    }
    if (!doprava || celkem === undefined || (vyzvednuti && !misto)) {
      setSubmitError("Vyberte prosím způsob dopravy.");
      setKrok(3);
      return;
    }
    if (platba === "dobirka" && !dobirkaPodporovana) {
      setSubmitError("Zvolený způsob dopravy neumožňuje platbu dobírkou – vyberte ji v kroku 3.");
      setKrok(3);
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      const detail = await createOrder({
        kontakt: { ...kontakt, email: kontakt.email.trim(), telefon: kontakt.telefon?.trim() || null },
        misto_id: misto?.id,
        dorucovaci_ulice: cil.ulice.trim(),
        dorucovaci_mesto: cil.mesto.trim(),
        dorucovaci_psc: cil.psc.trim(),
        dorucovaci_zeme: cil.zeme.trim().toUpperCase(),
        doprava_id: doprava.doprava_id,
        platba_metoda: platba,
        idempotency_klic: klic,
        poznamka: poznamka.trim() || null,
      }, host);
      clear();
      navigate(`${host ? "/host" : ""}/objednavka/${detail.objednavka_id}`, { state: { cerstve: true } });
    } catch (err) {
      // Hodnoty zůstávají ve formuláři – uživatel opraví jen chybné pole.
      if (err instanceof ApiError && err.status === 422) {
        const mapovane = chybyZAdresy(err);
        if (mapovane) {
          const { [""]: obecna, ...pole } = mapovane;
          if (Object.keys(pole).length > 0) {
            setChyby(pole);
            setSubmitError(obecna ?? null);
            setKrok(2);
            setFokusPole(Object.keys(pole)[0]);
          } else {
            setSubmitError(obecna ?? "Zkontrolujte prosím zadaná data ve formuláři.");
          }
        } else {
          setSubmitError("Zkontrolujte prosím zadaná data ve formuláři.");
        }
      } else {
        setSubmitError(err instanceof Error ? err.message : "Objednávku se nepodařilo vytvořit.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const steper = (
    <ol className="stepper" aria-label="Cesta nákupem">
      {KROKY.map((k) => {
        const stav = k.id < krok ? "done" : k.id === krok ? "active" : "todo";
        const jizOvereno = k.id <= overenyMax;
        return (
          <li key={k.id} className={`stepper__item stepper__item--${stav}`}>
            <button
              type="button"
              disabled={submitting || !jizOvereno}
              aria-current={k.id === krok ? "step" : undefined}
              onClick={() => { setSubmitError(null); setKrok(k.id); }}
            >
              <span className="stepper__num" aria-hidden="true">
                {k.id}
              </span>
              <span className="stepper__info">
                <span className="stepper__nazev">{k.nazev}</span>
                <span className="stepper__popis">{k.popis}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  const miniSeznam = (
    <ul className="mini">
      {cart.polozky.map((item) => (
        <li key={item.polozka_id}>
          <span className="mini__thumb" aria-hidden="true">
            <ProductImage productId={item.parfem_id} brand={item.znacka_nazev} name={item.nazev} />
          </span>
          <span className="mini__name">
            {item.pocet}× {item.nazev}
            <span className="mini__unit"> · {czk.format(item.cena)}/ks</span>
          </span>
          <span className="mini__price">{czk.format(item.soucet)}</span>
        </li>
      ))}
    </ul>
  );

  const soucty = (
    <dl className="totals">
      <div>
        <dt>Zboží</dt>
        <dd>{czk.format(cart.celkem_cena)}</dd>
      </div>
      <div>
        <dt>Doprava</dt>
        <dd>{doprava ? czk.format(doprava.cena) : "—"}</dd>
      </div>
    </dl>
  );

  return (
    <div className="checkout">
      <div className="page-head">
        <div>
          <h1>Dokončení nákupu</h1>
          <p>Před odesláním si zkontrolujte zboží, dodací údaje i celkovou cenu.</p>
        </div>
      </div>

      {steper}

      {submitError ? (
        <p className="auth__error" role="alert">
          {submitError}
        </p>
      ) : null}

      {krok === 1 ? (
        <section className="fs" aria-labelledby="co-krok1">
          <h2 ref={nadpisRef} className="checkout__nadpis" id="co-krok1" tabIndex={-1}>
            Zboží v košíku
          </h2>
          {zasobaZmenena.length > 0 ? (
            <p className="auth__error" role="alert">
              Zboží {zasobaZmenena.map((z) => z.nazev).join(", ")} má mezitím menší zásobu, než
              máte v košíku. Počty upravte v košíku.
            </p>
          ) : null}
          {miniSeznam}
          <p className="cart__grand">
            <span>Zboží celkem</span>
            <strong>{czk.format(cart.celkem_cena)}</strong>
          </p>
          <p className="checkout__fine">
            Konkrétní dopravu zvolíte ve třetím kroku. Její cenu připočteme k ceně zboží.
          </p>
          <div className="gate__actions">
            <Link to="/kosik" className="btn btn--ghost">
              ← Upravit košík
            </Link>
            <button type="button" className="btn btn--gold" onClick={pokracovat}>
              {host ? "Pokračovat bez registrace" : "Pokračovat k dodacím údajům"}
            </button>
            {host && <>
              <Link to="/prihlaseni" state={{ z: "/checkout" }} className="btn btn--ghost">Přihlásit se</Link>
              <Link to="/registrace" state={{ z: "/checkout" }} className="btn btn--ghost">Vytvořit účet</Link>
            </>}
          </div>
        </section>
      ) : (
        <div className={krok === 4 ? "checkout__review" : "checkout__grid"}>
          <form className="checkout__form" onSubmit={krok === 4 ? odeslat : pokracovat} noValidate>
            {krok === 2 ? (
              <section className="fs" aria-labelledby="co-krok2">
                <h2 ref={nadpisRef} className="checkout__nadpis" id="co-krok2" tabIndex={-1}>
                  Dodací údaje
                </h2>
                <div className="gate__actions">
                  {[false, true].map(v => <button key={String(v)} type="button" aria-pressed={v === vyzvednuti}
                    className={v === vyzvednuti ? "btn btn--gold" : "btn btn--ghost"}
                    onClick={() => {
                      if (v === vyzvednuti) return;
                      setVyzvednuti(v);
                      setMistoId("");
                      setChyby({});
                      const prvni = shipping?.find(s => Boolean(s.mista.length) === v);
                      if (prvni) vyberDopravu(prvni);
                      setOverenyMax(2);
                    }}>{v ? "Výdejní místo nebo box" : "Na adresu"}</button>)}
                </div>
                <KontaktniPole hodnoty={kontakt} nastav={k => { setKontakt(k); setOverenyMax(2); }}
                  chyby={chyby} vyzvednuti={vyzvednuti} />
                {vyzvednuti ? <p className="fs__note">Konkrétní místo vyberete v dalším kroku.</p> : <>
                {predvyplneno && <p className="fs__note" role="status">
                  Adresu z poslední objednávky můžete upravit.
                </p>}
                <label className={`field ${chyby.ulice ? "field--invalid" : ""}`} htmlFor="co-ulice">
                  <span>Ulice a číslo popisné</span>
                  <input
                    id="co-ulice"
                    ref={(el) => {
                      refs.current.ulice = el;
                    }}
                    value={adresa.ulice}
                    onChange={set("ulice")}
                    maxLength={120}
                    required
                    aria-required="true"
                    autoComplete="street-address"
                    placeholder="např. Na Vyhlídce 125/7 nebo jen 12A"
                    aria-invalid={chyby.ulice ? true : undefined}
                    aria-describedby={chyby.ulice ? "co-ulice-popis" : "co-ulice-npoveda"}
                  />
                  {chyby.ulice ? (
                    <small className="field__error" id="co-ulice-popis">
                      {chyby.ulice}
                    </small>
                  ) : (
                    <small className="field__hint" id="co-ulice-npoveda">
                      Číslo popisné i orientační (125/7, 12A) – u obcí bez ulice stačí číslo.
                    </small>
                  )}
                </label>
                <div className="form__row">
                  <label className={`field ${chyby.mesto ? "field--invalid" : ""}`} htmlFor="co-mesto">
                    <span>Město</span>
                    <input
                      id="co-mesto"
                      ref={(el) => {
                        refs.current.mesto = el;
                      }}
                      value={adresa.mesto}
                      onChange={set("mesto")}
                      maxLength={80}
                      required
                      aria-required="true"
                      autoComplete="address-level2"
                      aria-invalid={chyby.mesto ? true : undefined}
                      aria-describedby={chyby.mesto ? "co-mesto-popis" : undefined}
                    />
                    {chyby.mesto ? (
                      <small className="field__error" id="co-mesto-popis">
                        {chyby.mesto}
                      </small>
                    ) : null}
                  </label>
                  <label className={`field ${chyby.psc ? "field--invalid" : ""}`} htmlFor="co-psc">
                    <span>PSČ</span>
                    <input
                      id="co-psc"
                      ref={(el) => {
                        refs.current.psc = el;
                      }}
                      value={adresa.psc}
                      onChange={set("psc")}
                      maxLength={16}
                      inputMode={petimistne ? "numeric" : "text"}
                      autoComplete="postal-code"
                      required
                      aria-required="true"
                      placeholder="12345 nebo 123 45"
                      aria-invalid={chyby.psc ? true : undefined}
                      aria-describedby={chyby.psc ? "co-psc-popis" : "co-psc-npoveda"}
                    />
                    {chyby.psc ? (
                      <small className="field__error" id="co-psc-popis">
                        {chyby.psc}
                      </small>
                    ) : (
                      <small className="field__hint" id="co-psc-npoveda">
                        {petimistne ? "Zadejte pět číslic, například 123 45." : "Například 00-001 nebo SW1A 1AA."}
                      </small>
                    )}
                  </label>
                </div>
                <label className={`field ${chyby.zeme ? "field--invalid" : ""}`} htmlFor="co-zeme">
                  <span>Země (kód)</span>
                  <input
                    id="co-zeme"
                    ref={(el) => {
                      refs.current.zeme = el;
                    }}
                    value={adresa.zeme}
                    onChange={set("zeme")}
                    maxLength={2}
                    autoComplete="country"
                    required
                    aria-required="true"
                    aria-invalid={chyby.zeme ? true : undefined}
                    aria-describedby={chyby.zeme ? "co-zeme-popis" : "co-zeme-npoveda"}
                  />
                  {chyby.zeme ? (
                    <small className="field__error" id="co-zeme-popis">
                      {chyby.zeme}
                    </small>
                  ) : (
                    <small className="field__hint" id="co-zeme-npoveda">
                      Dvoupísmenný kód země, například CZ, SK nebo DE.
                    </small>
                  )}
                </label>
                </>}
                <label className="field" htmlFor="co-poznamka">
                  <span>Poznámka (volitelné)</span>
                  <textarea
                    id="co-poznamka"
                    className="field__area"
                    value={poznamka}
                    onChange={(e) => setPoznamka(e.target.value)}
                    maxLength={500}
                    rows={2}
                    placeholder="např. preferovaný čas doručení"
                  />
                </label>
                <div className="gate__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setKrok(1)}>
                    ← Zpět na košík
                  </button>
                  <button type="submit" className="btn btn--gold">
                    Pokračovat na dopravu
                  </button>
                </div>
              </section>
            ) : null}

            {krok === 3 ? (
              <section className="fs" aria-labelledby="co-krok3">
                <h2 ref={nadpisRef} className="checkout__nadpis" id="co-krok3" tabIndex={-1}>
                  Doprava a platba
                </h2>
                {shippingError ? (
                  <p className="auth__error" role="alert">
                    {shippingError}
                  </p>
                ) : null}
                {!shipping && !shippingError ? <LoadingBox text="Načítám způsoby dopravy…" /> : null}
                {shipping?.length === 0 ? <p role="alert">Žádný způsob dopravy není v nabídce.</p> : null}

                <fieldset className="fs__skupina">
                  <legend className="fs__legend">Doprava</legend>
                  {shipping ? (
                    <div className="ship">
                      {moznosti?.map((s) => (
                        <label
                          className={`ship__opt ${doprava?.doprava_id === s.doprava_id ? "is-active" : ""}`}
                          key={s.doprava_id}
                        >
                          <input
                            type="radio"
                            name="doprava"
                            value={s.doprava_id}
                            checked={doprava?.doprava_id === s.doprava_id}
                            onChange={() => vyberDopravu(s)}
                          />
                          <span className="ship__body">
                            <span className="ship__name">{s.nazev}</span>
                            <span className="ship__meta">
                              {s.dopravce_nazev} · {odhadDodani(s.odhad_dni)}
                              {s.sledovani ? " · sledovatelné" : ""}
                              {s.dobirka ? " · dobírku umožňuje" : ""}
                            </span>
                          </span>
                          <span className="ship__price">{czk.format(s.cena)}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                </fieldset>

                {vyzvednuti && doprava && <Vydejna key={doprava.doprava_id}
                  mista={doprava.mista} vybrano={misto} zvol={id => { setMistoId(id); setSubmitError(null); }} />}
                <fieldset className="fs__skupina">
                  <legend className="fs__legend">Platba</legend>
                  {platbaZmenena ? (
                    <p className="auth__info" role="status">
                      {platbaZmenena}
                    </p>
                  ) : null}
                  <div className="pay">
                    {PLATBY.map((m) => {
                      if (m === "hotovost" && !doprava?.nazev.toLowerCase().includes("osobní odběr")) return null;
                      const nepodporovana = m === "dobirka" && !dobirkaPodporovana;
                      return (
                        <label
                          key={m}
                          className={`pay__opt ${platba === m ? "is-active" : ""} ${nepodporovana ? "is-disabled" : ""}`}
                        >
                          <input
                            type="radio"
                            name="platba"
                            value={m}
                            checked={platba === m}
                            disabled={nepodporovana}
                            onChange={() => { setPlatba(m); setPlatbaZmenena(null); }}
                          />
                          <span className="pay__body">
                            <span className="pay__name">
                              {METODA_PLATBY_LABEL[m]}
                              {nepodporovana ? " – u této dopravy nedostupné" : ""}
                            </span>
                            <span className="pay__popis">
                              {nepodporovana
                                ? "Zvolený způsob dopravy neumožňuje platbu dobírkou."
                                : PLATBY_POPIS[m]}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="fs__note">
                    {doprava?.demo_platby && platba === "platebni_karta" ? "Na potvrzení objednávky můžete po dobu 30 minut simulovat platbu kartou." : "Pouze evidujeme zvolenou metodu platby."} Nic nehradíte.
                  </p>
                </fieldset>

                <div className="gate__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setKrok(2)}>
                    ← Zpět na dodací údaje
                  </button>
                  <button type="submit" className="btn btn--gold">
                    Pokračovat na rekapitulaci
                  </button>
                </div>
              </section>
            ) : null}

            {krok === 4 ? (
              <section className="fs" aria-labelledby="co-krok4">
                <h2 ref={nadpisRef} className="checkout__nadpis" id="co-krok4" tabIndex={-1}>
                  Rekapitulace objednávky
                </h2>
                {zasobaZmenena.length > 0 ? (
                  <p className="auth__error" role="alert">
                    Zboží {zasobaZmenena.map((z) => z.nazev).join(", ")} má mezitím menší zásobu,
                    než máte v košíku. Vraťte se ke košíku a upravte počty.
                  </p>
                ) : null}

                <h3 className="co-blok">Zboží</h3>
                {miniSeznam}
                {soucty}

                <p className="cart__grand">
                  <span>Celkem k úhradě</span>
                  <strong>{celkem === undefined ? "—" : czk.format(celkem)}</strong>
                </p>
                <h3 className="co-blok">Kam zboží doručíme</h3>
                <p className="order__addr">
                  {kontakt.jmeno} {kontakt.prijmeni}<br />{kontakt.email}<br />
                  {kontakt.telefon && <>{kontakt.telefon}<br /></>}
                  {misto && <strong>{misto.nazev}<br /></strong>}
                  {cil.ulice.trim()}
                  <br />
                  {cil.psc.trim()} {cil.mesto.trim()}
                  <br />
                  {cil.zeme.trim().toUpperCase()}
                </p>
                {poznamka.trim() ? (
                  <p className="order__muted">Poznámka: {poznamka.trim()}</p>
                ) : null}

                <h3 className="co-blok">Doprava</h3>
                <p className="order__muted">
                  {doprava?.nazev} · {doprava?.dopravce_nazev} · {odhadDodani(doprava?.odhad_dni ?? 0)}
                  {doprava?.dobirka ? " · dobírku umožňuje" : ""}
                </p>

                <h3 className="co-blok">Platba</h3>
                <p className="order__muted">
                  {METODA_PLATBY_LABEL[platba]} – {PLATBY_POPIS[platba]}
                  {doprava?.demo_platby && platba === "platebni_karta" && " Simulace je dostupná 30 minut po objednání."}
                </p>

                <p className="checkout__fine">
                  Košík se vyprázdní po vytvoření objednávky. Při výpadku spojení můžete odeslání na této stránce zopakovat.
                </p>

                <div className="gate__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setKrok(3)} disabled={submitting}>
                    ← Zpět na dopravu a platbu
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => setKrok(2)}
                    disabled={submitting}
                  >
                    ← Změnit dodací údaje
                  </button>
                </div>
                <button
                  type="submit"
                  className="btn btn--gold btn--block"
                  disabled={submitting || busy || celkem === undefined || zasobaZmenena.length > 0}
                >
                  {submitting ? "Odesílám objednávku…" : "Odeslat objednávku"}
                </button>
              </section>
            ) : null}
          </form>

          {krok !== 4 && <aside className="checkout__summary" aria-label="Průběžné shrnutí objednávky">
            <h3>Průběžné shrnutí</h3>
            {miniSeznam}
            {soucty}
            {doprava && celkem === undefined && (
              <p role="alert">Celkovou cenu se nepodařilo načíst. Obnovte prosím stránku.</p>
            )}
            <p className="cart__grand">
              <span>Celkem k úhradě</span>
              <strong>{celkem === undefined ? "—" : czk.format(celkem)}</strong>
            </p>
            {krok === 3 && (
              <button type="button" className="btn btn--ghost btn--block" onClick={() => setKrok(1)}>
                ← Zpět na košík
              </button>
            )}
          </aside>}
        </div>
      )}
    </div>
  );
}
