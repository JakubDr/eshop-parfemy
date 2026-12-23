import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { chybyZValidace, validujPrihlaseni, type ChybyPoli } from "../validation";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const kam = (location.state as { z?: string } | null)?.z ?? "/";

  const [form, setForm] = useState({ email: "", heslo: "" });
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [obecnaChyba, setObecnaChyba] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hesloVideno, setHesloVideno] = useState(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const hesloRef = useRef<HTMLInputElement | null>(null);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return; // zamezit dvojím odeslání
    const vysledek = validujPrihlaseni(form);
    setChyby(vysledek);
    if (Object.keys(vysledek).length > 0) {
      setObecnaChyba(null);
      if (vysledek.email) emailRef.current?.focus();
      else hesloRef.current?.focus();
      return;
    }
    setBusy(true);
    setObecnaChyba(null);
    try {
      await login({ email: form.email.trim(), heslo: form.heslo });
      navigate(kam, { replace: true });
    } catch (err) {
      // Hodnoty zůstávají zachované – uživatel zkouší znovu bez překlepování.
      if (err instanceof ApiError && err.status === 401) {
        // Záměrně NEZODPovídáme, zda existuje e-mail – ochrana účtů.
        setObecnaChyba("Zadaný e-mail nebo heslo není správně. Zkontrolujte je prosím.");
      } else if (err instanceof ApiError && err.status === 422) {
        const mapovane = chybyZValidace(err);
        if (mapovane) {
          const { [""]: obecna, ...pole } = mapovane;
          setChyby(pole);
          setObecnaChyba(obecna ?? null);
          if (pole.email) emailRef.current?.focus();
          else if (pole.heslo) hesloRef.current?.focus();
        } else {
          setObecnaChyba("Zkontrolujte prosím zadaná data v formuláři.");
        }
      } else {
        setObecnaChyba(err instanceof Error ? err.message : "Přihlášení se nezdařilo.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Přihlášení</h1>
        <p className="auth__sub">
          Nemáte účet?{" "}
          <Link to="/registrace" state={{ z: kam }}>
            Zaregistrujte se
          </Link>
        </p>

        {location.state?.zmenaHesla && (
          <p className="auth__info" role="status">Heslo bylo změněno. Přihlaste se prosím novým heslem.</p>
        )}
        {obecnaChyba ? (
          <p className="auth__error" role="alert">
            {obecnaChyba}
          </p>
        ) : null}

        <form onSubmit={odeslat} className="form" noValidate>
          <label className={`field ${chyby.email ? "field--invalid" : ""}`} htmlFor="login-email">
            <span>E-mail</span>
            <input
              id="login-email"
              ref={emailRef}
              type="email"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              aria-invalid={chyby.email ? true : undefined}
              aria-describedby={chyby.email ? "login-email-popis" : undefined}
            />
            {chyby.email ? (
              <small className="field__error" id="login-email-popis">
                {chyby.email}
              </small>
            ) : null}
          </label>
          <div className={`field ${chyby.heslo ? "field--invalid" : ""}`}>
            <label htmlFor="login-heslo">
              <span>Heslo</span>
            </label>
            <div className="heslo-obdelka">
              <input
                id="login-heslo"
                ref={hesloRef}
                type={hesloVideno ? "text" : "password"}
                value={form.heslo}
                onChange={set("heslo")}
                autoComplete="current-password"
                aria-invalid={chyby.heslo ? true : undefined}
                aria-describedby={chyby.heslo ? "login-heslo-popis" : undefined}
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
            {chyby.heslo ? (
              <small className="field__error" id="login-heslo-popis">
                {chyby.heslo}
              </small>
            ) : null}
          </div>
          <button type="submit" className="btn btn--gold btn--block" disabled={busy}>
            {busy ? "Přihlašuji…" : "Přihlásit se"}
          </button>
        </form>
        <Link className="security-link" to="/zapomenute-heslo">Zapomněli jste heslo?</Link>
        <p className="auth__note">
          Toto je školní demonstrační projekt s fiktivním zbožím i účty –
          neprobíhají zde žádné skutečné platby. Nový účet slouží vždy jen ke
          zkouškám, nesdílejte proto žádné skutečné osobní údaje.
        </p>
      </div>
    </div>
  );
}
