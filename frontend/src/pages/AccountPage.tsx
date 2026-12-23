import { HesloForm } from "./PasswordPages";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type Kontakt, czk, fetchMyOrders, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type OrderBrief } from "../types";
import { chybaJmeno, chybaTelefon, chybyZValidace, type ChybyPoli } from "../validation";

const pole = [
  ["jmeno", "Jméno", "given-name"],
  ["prijmeni", "Příjmení", "family-name"],
  ["telefon", "Telefon (nepovinný)", "tel"],
] as const;

function KontaktForm({ kontakt }: { kontakt: Kontakt }) {
  const { saveProfile } = useAuth();
  const [form, setForm] = useState({
    jmeno: kontakt.jmeno, prijmeni: kontakt.prijmeni, telefon: kontakt.telefon ?? "",
  });
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [ukladam, setUkladam] = useState(false);
  const [ulozeno, setUlozeno] = useState(false);

  async function ulozit(e: FormEvent) {
    e.preventDefault();
    if (ukladam) return;
    setUlozeno(false);
    const errors: ChybyPoli = {};
    for (const [key, label] of pole) {
      const chyba = key === "telefon" ? chybaTelefon(form.telefon) : chybaJmeno(form[key], label);
      if (chyba) errors[key] = chyba;
    }
    setChyby(errors);
    if (Object.keys(errors).length) return;
    setUkladam(true);
    try {
      const updated = await saveProfile(form);
      setForm({
        jmeno: updated.jmeno, prijmeni: updated.prijmeni, telefon: updated.telefon ?? "",
      });
      setUlozeno(true);
    } catch (err) {
      setChyby(chybyZValidace(err) ?? { "": "Údaje se nepodařilo uložit. Zkuste to prosím znovu." });
    } finally {
      setUkladam(false);
    }
  }

  return (
    <form className="form" onSubmit={ulozit} noValidate>
      {pole.map(([key, label, autocomplete]) => (
        <label key={key} className={`field ${chyby[key] ? "field--invalid" : ""}`}>
          <span>{label}</span>
          <input name={key} type={key === "telefon" ? "tel" : "text"} autoComplete={autocomplete}
            required={key !== "telefon"} disabled={ukladam} value={form[key]}
            aria-invalid={!!chyby[key]} aria-describedby={chyby[key] ? key + "-chyba" : undefined}
            onChange={(e) => {
              setForm({ ...form, [key]: e.target.value });
              setChyby({ ...chyby, [key]: "", "": "" });
              setUlozeno(false);
            }} />
          {chyby[key] && <small id={key + "-chyba"} className="field__error" role="alert">{chyby[key]}</small>}
        </label>
      ))}
      {chyby[""] && <p role="alert" className="auth__error">{chyby[""]}</p>}
      {ulozeno && <p role="status" className="banner banner--ok">Údaje jsme uložili.</p>}
      <button className="btn btn--gold" disabled={ukladam}>{ukladam ? "Ukládám…" : "Uložit změny"}</button>
    </form>
  );
}

export default function AccountPage() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (status !== "authed") return;
    const controller = new AbortController();
    setError(null);
    fetchMyOrders(controller.signal)
      .then(setOrders)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [status, reload]);

  if (status !== "authed" || !user) {
    return (
      <div className="gate">
        <h1>Můj účet</h1>
        <p>Pro zobrazení profilu a nákupů se prosím přihlaste.</p>
        <Link to="/prihlaseni" state={{ z: "/ucet" }} className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  function odhlasit() {
    logout();
    navigate("/");
  }

  const posledni = orders?.slice(0, 3) ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Můj účet</h1>
          <p>Kontaktní údaje, zabezpečení a historie nákupů.</p>
        </div>
      </div>

      <div className="account">
        <section className="fs" aria-labelledby="ucet-profil">
          <h2 className="fs__legend" id="ucet-profil">
            Profil
          </h2>
          <dl className="totals">
            <div><dt>E-mail</dt><dd>{user.email}</dd></div>
          </dl>
          {user.role === "zakaznik" ? (
            <KontaktForm key={user.uzivatel_id} kontakt={user} />
          ) : <p>{user.jmeno} {user.prijmeni} · {user.telefon ?? "Telefon neuveden"}</p>}
          <button type="button" className="btn btn--ghost" onClick={odhlasit}>
            Odhlásit se
          </button>
        </section>

        <section className="fs" aria-labelledby="ucet-zabezpeceni">
          <h2 className="fs__legend" id="ucet-zabezpeceni">Zabezpečení účtu</h2>
          <HesloForm key={user.uzivatel_id} />
        </section>

        <section className="fs account-history" aria-labelledby="ucet-historie">
          <h2 className="fs__legend" id="ucet-historie">
            Poslední objednávky
          </h2>
          {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
          {!orders && !error ? <LoadingBox text="Načítám objednávky…" /> : null}
          {orders && orders.length === 0 ? (
            <EmptyBox title="Zatím jste nic nekoupili" hint="Až dokončíte první nákup, objeví se tady." />
          ) : null}
          {orders && orders.length > 0 ? (
            <>
              <div className="orders">
                {posledni.map((o) => (
                  <Link
                    to={`/objednavka/${o.objednavka_id}`}
                    className="order-row"
                    key={o.objednavka_id}
                  >
                    <div className="order-row__main">
                      <span className="order-row__id">Objednávka #{o.objednavka_id}</span>
                      <span className="order-row__date">{formatUtcNaive(o.vytvoreno)}</span>
                    </div>
                    <div className="order-row__end">
                      <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                      <strong className="order-row__total">{czk.format(o.celkova_cena)}</strong>
                    </div>
                  </Link>
                ))}
              </div>
              <p className="account__poznamka">
                <Link to="/objednavky">Zobrazit celou historii objednávek</Link>
              </p>
            </>
          ) : null}
        </section>
      </div>
    </>
  );
}
