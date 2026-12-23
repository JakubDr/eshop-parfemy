import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { czk, fetchMyOrders, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type OrderBrief } from "../types";

/**
 * Můj účet (fáze 8A) – přehled vlastního profilu a nákupů.
 *
 * Bezpečnost: pracujeme výhradně s tokem přihlášeného zákazníka přes
 * `/api/auth/me` a `/api/orders`. Žádné administrační endpointy, žádné
 * cizí ID od klienta, žádné PII v localStorage. Úpravu profilu zatím
 * rozhraní neumožňuje (backend nemá zákaznický PATCH endpoint) –
 * poctivě to říkáme uživatelovi.
 */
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
          <p>Vaše údaje, vaše objednávky. Odtud se můžete odhlásit nebo projít historii nákupů.</p>
        </div>
      </div>

      <div className="account">
        <section className="fs" aria-labelledby="ucet-profil">
          <h2 className="fs__legend" id="ucet-profil">
            Profil
          </h2>
          <dl className="totals">
            <div>
              <dt>Jméno a příjmení</dt>
              <dd>
                {user.jmeno} {user.prijmeni}
              </dd>
            </div>
            <div>
              <dt>E-mail</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Telefon</dt>
              <dd>{user.telefon ?? "neuveden"}</dd>
            </div>
          </dl>
          <p className="account__poznamka">
            Změnu jména, příjmení nebo telefonu zatím obchodu předá zákaznická podpora –
            rozhraní pro vlastní úpravu zatím nemáme. E-mail přihlašovacího účtu ani heslo
            zde změnit nelze.
          </p>
          <button type="button" className="btn btn--ghost" onClick={odhlasit}>
            Odhlásit se
          </button>
        </section>

        <section className="fs" aria-labelledby="ucet-historie">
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
              {orders.length > posledni.length ? (
                <p className="account__poznamka">
                  Zobrazili jsme {posledni.length} z {orders.length} objednávek.{" "}
                  <Link to="/objednavky">Zobrazit celou historii</Link>
                </p>
              ) : null}
            </>
          ) : null}
          <p className="account__poznamka">
            Adresu ani kontakt pro doručení účet neuchovává – zadáváte je vždy při dokončování
            nákupu. Žádné osobní údaje si nepamatujeme v prohlížeči.
          </p>
        </section>
      </div>
    </>
  );
}
