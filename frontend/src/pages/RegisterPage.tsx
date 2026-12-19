import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

const HESLO_HINT = "min. 10 znaků, alespoň jedno písmeno a jedna číslice";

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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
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
      setError(err instanceof Error ? err.message : "Registrace se nezdařila.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Vytvořit účet</h1>
        <p className="auth__sub">
          Už máš účet?{" "}
          <Link to="/prihlaseni" state={{ z: kam }}>
            Přihlásit se
          </Link>
        </p>

        {error ? <p className="auth__error">{error}</p> : null}

        <form onSubmit={odeslat} className="form" noValidate>
          <div className="form__row">
            <label className="field">
              <span>Jméno</span>
              <input value={form.jmeno} onChange={set("jmeno")} required minLength={2} maxLength={50} autoComplete="given-name" />
            </label>
            <label className="field">
              <span>Příjmení</span>
              <input value={form.prijmeni} onChange={set("prijmeni")} required minLength={2} maxLength={50} autoComplete="family-name" />
            </label>
          </div>
          <label className="field">
            <span>E-mail</span>
            <input type="email" value={form.email} onChange={set("email")} required maxLength={120} autoComplete="email" />
          </label>
          <label className="field">
            <span>Heslo</span>
            <input type="password" value={form.heslo} onChange={set("heslo")} required minLength={10} maxLength={128} autoComplete="new-password" />
            <small className="field__hint">{HESLO_HINT}</small>
          </label>
          <label className="field">
            <span>Telefon (volitelné)</span>
            <input value={form.telefon} onChange={set("telefon")} maxLength={20} autoComplete="tel" placeholder="+420 …" />
          </label>
          <button type="submit" className="btn btn--gold btn--block" disabled={busy}>
            {busy ? "Registruji…" : "Vytvořit účet a přihlásit"}
          </button>
        </form>
      </div>
    </div>
  );
}
