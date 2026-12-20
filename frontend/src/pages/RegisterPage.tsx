import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { chybyZValidace, validujRegistraci, type ChybyPoli } from "../validation";

const HESLO_HINT = "Min. 10 znaků, alespoň jedno písmeno a jedna číslice.";

const POLE_PORADI = ["jmeno", "prijmeni", "email", "heslo", "telefon"] as const;
type Pole = (typeof POLE_PORADI)[number];

const REFERENCE: Record<Pole, string> = {
  jmeno: "reg-jmeno",
  prijmeni: "reg-prijmeni",
  email: "reg-email",
  heslo: "reg-heslo",
  telefon: "reg-telefon",
};

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const kam = (location.state as { z?: string } | null)?.z ?? "/";

  const [form, setForm] = useState({
    jmeno: "",
    prijmeni: "",
    email: "",
    heslo: "",
    telefon: "",
  });
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [obecnaChyba, setObecnaChyba] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hesloVideno, setHesloVideno] = useState(false);
  const refs = useRef({
    jmeno: null as HTMLInputElement | null,
    prijmeni: null as HTMLInputElement | null,
    email: null as HTMLInputElement | null,
    heslo: null as HTMLInputElement | null,
    telefon: null as HTMLInputElement | null,
  });

  const set = (key: Pole) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  /** Seskupí první chybné pole, aby uživatel hned věděl, kam opravit. */
  const naskokujNaChybu = (vysledek: ChybyPoli) => {
    const prvni = POLE_PORADI.find((pole) => vysledek[pole]);
    if (prvni) refs.current[prvni]?.focus();
  };

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return; // zamezit dvojím odeslání
    const vysledek = validujRegistraci(form);
    setChyby(vysledek);
    if (Object.keys(vysledek).length > 0) {
      setObecnaChyba(null);
      naskokujNaChybu(vysledek);
      return;
    }
    setBusy(true);
    setObecnaChyba(null);
    try {
      await register({
        jmeno: form.jmeno.trim(),
        prijmeni: form.prijmeni.trim(),
        email: form.email.trim(),
        heslo: form.heslo,
        telefon: form.telefon.trim() || null,
      });
      navigate(kam, { replace: true });
    } catch (err) {
      // Hodnoty zůstávají zachované – uživatel opravuje jen chybná pole.
      if (err instanceof ApiError && err.status === 409) {
        setChyby({ email: "Tento e-mail už je zaregistrovaný. Zkuste se přihlásit." });
        refs.current.email?.focus();
      } else if (err instanceof ApiError && err.status === 422) {
        const mapovane = chybyZValidace(err);
        if (mapovane) {
          const { [""]: obecna, ...pole } = mapovane;
          setChyby(pole);
          setObecnaChyba(obecna ?? null);
          naskokujNaChybu(pole);
        } else {
          setObecnaChyba("Zkontrolujte prosím zadaná data v formuláři.");
        }
      } else {
        setObecnaChyba(err instanceof Error ? err.message : "Registrace se nezdařila.");
      }
    } finally {
      setBusy(false);
    }
  };

  const popis = (pole: Pole) => `${REFERENCE[pole]}-popis`;

  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Vytvořit účet</h1>
        <p className="auth__sub">
          Již máte účet?{" "}
          <Link to="/prihlaseni" state={{ z: kam }}>
            Přihlásit se
          </Link>
        </p>

        {obecnaChyba ? (
          <p className="auth__error" role="alert">
            {obecnaChyba}
          </p>
        ) : null}

        <form onSubmit={odeslat} className="form" noValidate>
          <div className="form__row">
            <label
              className={`field ${chyby.jmeno ? "field--invalid" : ""}`}
              htmlFor={REFERENCE.jmeno}
            >
              <span>Jméno</span>
              <input
                id={REFERENCE.jmeno}
                ref={(el) => {
                  refs.current.jmeno = el;
                }}
                value={form.jmeno}
                onChange={set("jmeno")}
                maxLength={50}
                autoComplete="given-name"
                aria-invalid={chyby.jmeno ? true : undefined}
                aria-describedby={chyby.jmeno ? popis("jmeno") : undefined}
              />
              {chyby.jmeno ? (
                <small className="field__error" id={popis("jmeno")}>
                  {chyby.jmeno}
                </small>
              ) : null}
            </label>
            <label
              className={`field ${chyby.prijmeni ? "field--invalid" : ""}`}
              htmlFor={REFERENCE.prijmeni}
            >
              <span>Příjmení</span>
              <input
                id={REFERENCE.prijmeni}
                ref={(el) => {
                  refs.current.prijmeni = el;
                }}
                value={form.prijmeni}
                onChange={set("prijmeni")}
                maxLength={50}
                autoComplete="family-name"
                aria-invalid={chyby.prijmeni ? true : undefined}
                aria-describedby={chyby.prijmeni ? popis("prijmeni") : undefined}
              />
              {chyby.prijmeni ? (
                <small className="field__error" id={popis("prijmeni")}>
                  {chyby.prijmeni}
                </small>
              ) : null}
            </label>
          </div>
          <label className={`field ${chyby.email ? "field--invalid" : ""}`} htmlFor={REFERENCE.email}>
            <span>E-mail</span>
            <input
              id={REFERENCE.email}
              ref={(el) => {
                refs.current.email = el;
              }}
              type="email"
              value={form.email}
              onChange={set("email")}
              maxLength={120}
              autoComplete="email"
              aria-invalid={chyby.email ? true : undefined}
              aria-describedby={chyby.email ? popis("email") : undefined}
            />
            {chyby.email ? (
              <small className="field__error" id={popis("email")}>
                {chyby.email}
              </small>
            ) : null}
          </label>
          <div className={`field ${chyby.heslo ? "field--invalid" : ""}`}>
            <label htmlFor={REFERENCE.heslo}>
              <span>Heslo</span>
            </label>
            <div className="heslo-obdelka">
              <input
                id={REFERENCE.heslo}
                ref={(el) => {
                  refs.current.heslo = el;
                }}
                type={hesloVideno ? "text" : "password"}
                value={form.heslo}
                onChange={set("heslo")}
                maxLength={128}
                autoComplete="new-password"
                aria-invalid={chyby.heslo ? true : undefined}
                aria-describedby={`${popis("heslo")} ${REFERENCE.heslo}-hint`}
              />
              <button
                type="button"
                className="heslo-prepinac"
                onClick={() => setHesloVideno((v) => !v)}
                aria-label={hesloVideno ? "Skrýt heslo" : "Zobrazit heslo"}
                aria-pressed={hesloVideno}
              >
                {hesloVideno ? "Skrýt" : "Zobrazit"}
              </button>
            </div>
            <small className="field__hint" id={`${REFERENCE.heslo}-hint`}>
              {HESLO_HINT}
            </small>
            {chyby.heslo ? (
              <small className="field__error" id={popis("heslo")}>
                {chyby.heslo}
              </small>
            ) : null}
          </div>
          <label
            className={`field ${chyby.telefon ? "field--invalid" : ""}`}
            htmlFor={REFERENCE.telefon}
          >
            <span>Telefon (volitelné)</span>
            <input
              id={REFERENCE.telefon}
              ref={(el) => {
                refs.current.telefon = el;
              }}
              value={form.telefon}
              onChange={set("telefon")}
              maxLength={20}
              autoComplete="tel"
              placeholder="+420 …"
              aria-invalid={chyby.telefon ? true : undefined}
              aria-describedby={chyby.telefon ? popis("telefon") : undefined}
            />
            {chyby.telefon ? (
              <small className="field__error" id={popis("telefon")}>
                {chyby.telefon}
              </small>
            ) : null}
          </label>
          <button type="submit" className="btn btn--gold btn--block" disabled={busy}>
            {busy ? "Vytvářím účet…" : "Vytvořit účet a přihlásit"}
          </button>
        </form>
      </div>
    </div>
  );
}
