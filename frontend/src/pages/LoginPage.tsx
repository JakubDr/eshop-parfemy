import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const kam = (location.state as { z?: string } | null)?.z ?? "/";

  const [form, setForm] = useState({ email: "", heslo: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login({ email: form.email.trim(), heslo: form.heslo });
      navigate(kam, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Přihlášení se nezdařilo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">Přihlášení</h1>
        <p className="auth__sub">
          Nemáš účet?{" "}
          <Link to="/registrace" state={{ z: kam }}>
            Zaregistruj se
          </Link>
        </p>

        {error ? <p className="auth__error">{error}</p> : null}

        <form onSubmit={odeslat} className="form" noValidate>
          <label className="field">
            <span>E-mail</span>
            <input type="email" value={form.email} onChange={set("email")} required autoComplete="email" />
          </label>
          <label className="field">
            <span>Heslo</span>
            <input type="password" value={form.heslo} onChange={set("heslo")} required autoComplete="current-password" />
          </label>
          <button type="submit" className="btn btn--gold btn--block" disabled={busy}>
            {busy ? "Přihlašuji…" : "Přihlásit se"}
          </button>
        </form>
        <p className="auth__note">
          Role účtu (zákazník / administrátor) rozhoduje backend. Administrátora
          vytváří pouze operátor přes CLI – běžná registrace vždy vytvoří zákazníka.
        </p>
      </div>
    </div>
  );
}
