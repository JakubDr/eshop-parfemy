import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, dostupnostObnovy, obnovHeslo, obnovPristup, pozadejOObnovu, zmenHeslo } from "../api";
import { useAuth } from "../auth";
import { chybaEmail, chybyHeslo, type ChybyPoli } from "../validation";

// Před inicializací routeru. Fragment se neposílá serveru ani neukládá do úložišť.
let vstup = "";
if (location.pathname === "/nove-heslo" && location.hash) {
  vstup = location.hash.slice(1);
  history.replaceState(null, "", location.pathname);
}

function zprava(error: unknown) {
  return error instanceof ApiError ? error.message : "Požadavek se nezdařil. Zkuste to prosím znovu.";
}

function zamereni(form: HTMLFormElement, chyby: ChybyPoli) {
  const pole = form.elements.namedItem(Object.keys(chyby)[0]);
  if (pole instanceof HTMLInputElement) pole.focus();
}

function Pole({ jmeno, popis, chyba }: { jmeno: string; popis: string; chyba?: string }) {
  const [videt, setVidet] = useState(false);
  const id = "heslo-" + jmeno;
  return (
    <div className={`field ${chyba ? "field--invalid" : ""}`}>
      <label htmlFor={id}><span>{popis}</span></label>
      <div className="heslo-obdelka">
        <input id={id} type={videt ? "text" : "password"} name={jmeno} required
          autoComplete={jmeno === "soucasne" ? "current-password" : "new-password"}
          spellCheck={false} autoCapitalize="none" aria-invalid={!!chyba}
          aria-describedby={chyba ? id + "-chyba" : jmeno === "nove" ? "pravidla-hesla" : undefined} />
        <button type="button" className="heslo-prepinac" onClick={() => setVidet(!videt)}
          aria-label={`${videt ? "Skrýt" : "Zobrazit"} ${popis.toLowerCase()}`} aria-pressed={videt}>
          {videt ? "Skrýt" : "Zobrazit"}
        </button>
      </div>
      {chyba && <small id={id + "-chyba"} className="field__error" role="alert">{chyba}</small>}
    </div>
  );
}

export function HesloForm({ kod }: { kod?: string }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [busy, setBusy] = useState(false);
  const reset = kod !== undefined;

  async function uloz(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const soucasne = String(data.get("soucasne") ?? "");
    const nove = String(data.get("nove") ?? "");
    const potvrzeni = String(data.get("potvrzeni") ?? "");
    const pole: ChybyPoli = {};
    if (!reset && !soucasne) pole.soucasne = "Zadejte současné heslo.";
    const chyba = chybyHeslo(nove);
    if (chyba) pole.nove = chyba;
    else if (soucasne === nove) pole.nove = "Zvolte jiné heslo než současné.";
    if (!potvrzeni) pole.potvrzeni = "Zadejte nové heslo ještě jednou.";
    else if (potvrzeni !== nove) pole.potvrzeni = "Zadaná hesla se neshodují.";
    setChyby(pole);
    if (Object.keys(pole).length) return zamereni(form, pole);
    setBusy(true);
    try {
      if (reset) await obnovHeslo({ kod, nove, potvrzeni });
      else await zmenHeslo({ soucasne, nove, potvrzeni });
      logout();
      navigate("/prihlaseni", { replace: true, state: { zmenaHesla: true } });
    } catch (error) {
      const text = zprava(error);
      if (error instanceof ApiError && error.status === 403) pole.soucasne = text;
      else if (text.startsWith("Nové heslo")) pole.nove = text;
      else if (error instanceof ApiError && error.status === 422) pole.nove = "Zkontrolujte požadavky na heslo.";
      else pole.form = text;
      setChyby({ ...pole });
      zamereni(form, pole);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form security-form" method="post" onSubmit={uloz} noValidate>
      <p className="auth__sub" id="pravidla-hesla">
        Použijte 10 až 128 znaků, alespoň jedno písmeno a jednu číslici.
        Po změně hesla Vás odhlásíme na všech zařízeních.
      </p>
      {!reset && <Pole jmeno="soucasne" popis="Současné heslo" chyba={chyby.soucasne} />}
      <Pole jmeno="nove" popis="Nové heslo" chyba={chyby.nove} />
      <Pole jmeno="potvrzeni" popis="Potvrzení nového hesla" chyba={chyby.potvrzeni} />
      {chyby.form && <p className="auth__error" role="alert">{chyby.form}</p>}
      <button className="btn btn--gold btn--block" type="submit" disabled={busy}>
        {busy ? "Ukládám…" : reset ? "Nastavit nové heslo" : "Změnit heslo"}
      </button>
    </form>
  );
}

function useOmezeniObnovy() {
  const [zprava, nastav] = useState("Ověřujeme dostupnost obnovy hesla…");
  useEffect(() => {
    const controller = new AbortController();
    dostupnostObnovy(controller.signal).then(({ dostupna }) => {
      if (!controller.signal.aborted) nastav(dostupna ? "" :
        "Ve školním demu je odesílání e-mailů vypnuté. Zapomenuté heslo proto nelze obnovit ani přes správce.");
    }).catch(() => {
      if (!controller.signal.aborted) nastav("Dostupnost obnovy se nepodařilo ověřit. Zkuste to prosím později.");
    });
    return () => controller.abort();
  }, []);
  return zprava;
}

export function NastavitHeslo() {
  const omezeni = useOmezeniObnovy();
  const [kod] = useState(vstup);
  useEffect(() => { vstup = ""; }, []);
  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Nové heslo</h1>
        {omezeni ? <p className="auth__sub" role="status">{omezeni}</p> :
          /^[a-zA-Z0-9_-]{43}$/.test(kod) ? <HesloForm kod={kod} /> : (
          <p className="auth__sub">Odkaz chybí nebo je neúplný. Otevřete jej znovu z e-mailu.</p>
        )}
        {omezeni ? <Link className="security-link" to="/prihlaseni">Zpět k přihlášení</Link> :
          <Link className="security-link" to="/zapomenute-heslo">Požádat o nový odkaz</Link>}
      </div>
    </div>
  );
}

export function ZapomenuteHeslo() {
  const omezeni = useOmezeniObnovy();
  const [chyba, setChyba] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function posli(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    const text = chybaEmail(email);
    setChyba(text ?? "");
    if (text) return zamereni(form, { email: text });
    setBusy(true);
    try {
      setInfo((await pozadejOObnovu(email)).detail);
    } catch (error) {
      setChyba(error instanceof ApiError && error.status === 422 ? "Zadejte platný e-mail." : zprava(error));
      zamereni(form, { email: "email" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Obnova hesla</h1>
        {omezeni ? <p className="auth__sub" role="status">{omezeni}</p> : info ? <p className="auth__info" role="status">{info}</p> : (
          <form onSubmit={posli} method="post" noValidate>
            <p className="auth__sub">Zadejte e-mail svého zákaznického účtu. Jednorázový odkaz platí 30 minut.</p>
            <label className={`field ${chyba ? "field--invalid" : ""}`} htmlFor="obnova-email">
              <span>E-mail</span>
              <input id="obnova-email" name="email" type="email" autoComplete="email" required
                aria-invalid={!!chyba} aria-describedby={chyba ? "obnova-chyba" : undefined} />
            </label>
            {chyba && <p id="obnova-chyba" className="field__error" role="alert">{chyba}</p>}
            <button type="submit" disabled={busy} className="btn btn--gold btn--block">
              {busy ? "Zpracovávám…" : "Požádat o odkaz"}
            </button>
          </form>
        )}
        <Link className="security-link" to="/prihlaseni">Zpět k přihlášení</Link>
      </div>
    </div>
  );
}

export function ObnovaSpravcem({ id }: { id: number }) {
  const omezeni = useOmezeniObnovy();
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [chyby, setChyby] = useState<ChybyPoli>({});

  async function posli(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const soucasne = String(data.get("soucasne") ?? "");
    const potvrzeno = data.has("potvrzeno");
    const pole: ChybyPoli = {};
    if (!soucasne) pole.soucasne = "Zadejte své heslo správce.";
    if (!potvrzeno) pole.potvrzeno = "Potvrďte žádost o obnovu.";
    setChyby(pole);
    if (Object.keys(pole).length) return zamereni(form, pole);
    setBusy(true);
    try {
      setInfo((await obnovPristup(id, soucasne, potvrzeno)).detail);
    } catch (error) {
      form.reset();
      if (error instanceof ApiError && error.status === 403) setChyby({ soucasne: zprava(error) });
      else setChyby({ form: zprava(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="security-admin" onToggle={e => {
      if (!e.currentTarget.open) e.currentTarget.querySelector("form")?.reset();
    }}>
      <summary>Obnovit přístup k účtu</summary>
      {omezeni ? <p className="auth__sub" role="status">{omezeni}</p> : info ? <p role="status" className="auth__info">{info}</p> : (
        <form className="security-form" method="post" onSubmit={posli} noValidate>
          <p className="auth__sub">Odkaz je určen pouze pro e-mail zákaznického účtu. Heslo si zákazník nastaví sám.</p>
          <Pole jmeno="soucasne" popis="Vaše heslo správce" chyba={chyby.soucasne} />
          <label className="security-confirm">
            <input type="checkbox" name="potvrzeno" required aria-invalid={!!chyby.potvrzeno} />
            Potvrzuji obnovu účtu č. {id}.
          </label>
          {chyby.potvrzeno && <p className="field__error" role="alert">{chyby.potvrzeno}</p>}
          {chyby.form && <p className="auth__error" role="alert">{chyby.form}</p>}
          <button type="submit" className="btn btn--gold" disabled={busy}>
            {busy ? "Zpracovávám…" : "Potvrdit obnovu přístupu"}
          </button>
        </form>
      )}
    </details>
  );
}
