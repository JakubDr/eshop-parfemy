import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { czk, fetchMyOrders, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type OrderBrief } from "../types";

export default function OrdersPage() {
  const { status } = useAuth();
  const [orders, setOrders] = useState<OrderBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (status !== "authed") return;
    const controller = new AbortController();
    setError(null);
    fetchMyOrders()
      .then(setOrders)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [status, reload]);

  if (status !== "authed") {
    return (
      <div className="gate">
        <h1>Moje objednávky</h1>
        <p>Pro zobrazení historie se prosím přihlas.</p>
        <Link to="/prihlaseni" state={{ z: "/objednavky" }} className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} />;
  if (!orders) return <LoadingBox text="Načítám objednávky…" />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Moje objednávky</h1>
          <p>Historie tvého nákupu. Detail každé objednávky otevřeš kliknutím.</p>
        </div>
      </div>

      {orders.length === 0 ? (
        <EmptyBox title="Zatím jsi nic nekoupil" hint="Až dokončíš první nákup, objeví se tady." />
      ) : (
        <div className="orders">
          {orders.map((o) => (
            <Link to={`/objednavka/${o.objednavka_id}`} className="order-row" key={o.objednavka_id}>
              <div className="order-row__main">
                <span className="order-row__id">Objednávka #{o.objednavka_id}</span>
                <span className="order-row__date">{formatUtcNaive(o.vytvoreno)}</span>
                <span className="order-row__count">{o.pocet_polozek} ks</span>
              </div>
              <div className="order-row__end">
                <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                <strong className="order-row__total">{czk.format(o.celkova_cena)}</strong>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
