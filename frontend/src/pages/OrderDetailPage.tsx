import ProductImage from "../components/ProductImage";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { czk, fetchMyOrder, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  METODA_PLATBY_LABEL,
  STAV_OBJEDNAVKY_LABEL,
  STAV_PLATBY_LABEL,
  type OrderDetail,
} from "../types";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { status } = useAuth();
  const location = useLocation();
  const cerstve = (location.state as { cerstve?: boolean } | null)?.cerstve ?? false;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (status !== "authed") return;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa objednávky.");
      return;
    }
    const controller = new AbortController();
    setError(null);
    fetchMyOrder(numericId, controller.signal)
      .then(setOrder)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [status, id, reload]);

  if (status !== "authed") {
    return (
      <div className="gate">
        <h1>Detail objednávky</h1>
        <p>Pro zobrazení objednávky se prosím přihlaste.</p>
        <Link to="/prihlaseni" state={{ z: `/objednavka/${id}` }} className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} />;
  if (!order) return <LoadingBox text="Načítám objednávku…" />;

  return (
    <>
      {cerstve ? (
        <div className="banner banner--ok" role="status">
          Děkujeme! Vaše objednávka <strong>#{order.objednavka_id}</strong> byla úspěšně vytvořena.
        </div>
      ) : null}

      <div className="order">
        <div className="order__head">
          <div>
            <Link to="/objednavky" className="detail__back">
              ← Zpět na historii
            </Link>
            <h1 className="order__title">Objednávka #{order.objednavka_id}</h1>
            <p className="order__date">Vytvořeno {formatUtcNaive(order.vytvoreno)}</p>
          </div>
          <span className={`pill pill--${order.stav}`}>{STAV_OBJEDNAVKY_LABEL[order.stav]}</span>
        </div>

        <div className="order__grid">
          <section className="order__block">
            <h2>Zboží</h2>
            <table className="order-table order-table--items">
              <thead>
                <tr>
                  <th>Produkt</th>
                  <th className="num">Kusů</th>
                  <th className="num">Jednotková cena</th>
                  <th className="num">Součet</th>
                </tr>
              </thead>
              <tbody>
                {order.polozky.map((p) => (
                  <tr key={p.polozka_id}>
                    <td>
                      <span className="mini__thumb order-thumb">
                        <ProductImage productId={p.parfem_id} brand={p.znacka_nazev} name={p.nazev} />
                      </span>
                      <strong>{p.znacka_nazev}</strong> {p.nazev}
                      {p.sleva_procent > 0 ? (
                        <span className="badge badge--conc"> -{p.sleva_procent}% </span>
                      ) : null}
                    </td>
                    <td className="num"><span aria-hidden="true">Počet kusů</span>{p.pocet}</td>
                    <td className="num"><span aria-hidden="true">Cena za kus</span>{czk.format(p.cena_za_kus)}</td>
                    <td className="num"><span aria-hidden="true">Součet</span>{czk.format(p.soucet)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Zboží celkem</td>
                  <td className="num">
                    {czk.format(order.polozky.reduce((s, p) => s + p.soucet, 0))}
                  </td>
                </tr>
                <tr>
                  <td colSpan={3}>Doprava – {order.doprava_nazev}</td>
                  <td className="num">{czk.format(order.cena_dopravy)}</td>
                </tr>
                <tr>
                  <td colSpan={3}>
                    <strong>Celkem k úhradě</strong>
                  </td>
                  <td className="num">
                    <strong>{czk.format(order.celkova_cena)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          <aside className="order__side">
            <section className="order__block">
              <h2>Doprava do</h2>
              <p className="order__addr">
                {order.dorucovaci_ulice}
                <br />
                {order.dorucovaci_psc} {order.dorucovaci_mesto}
                <br />
                {order.dorucovaci_zeme}
              </p>
              <p className="order__muted">
                Dopravce: {order.dopravce_nazev}
                {order.tracking_kod ? ` · sledovací kód: ${order.tracking_kod}` : " · sledovací kód zatím nebyl zadán"}
              </p>
            </section>

            <section className="order__block">
              <h2>Platba</h2>
              {order.platba ? (
                <>
                  <p className="order__muted">
                    {METODA_PLATBY_LABEL[order.platba.metoda]} · {czk.format(order.platba.castka)}
                  </p>
                  <p>
                    <span className={`pill pill--${order.platba.stav === "zaplacena" ? "zaplacena" : "cekajici"}`}>
                      {STAV_PLATBY_LABEL[order.platba.stav]}
                    </span>
                  </p>
                  {order.platba.datum_platby ? (
                    <p className="order__muted">Zaplaceno {formatUtcNaive(order.platba.datum_platby)}</p>
                  ) : null}
                </>
              ) : (
                <p className="order__muted">bez platební evidence</p>
              )}
            </section>

            <section className="order__block">
              <h2>Stavový vývoj</h2>
              <ol className="timeline">
                {order.historie.map((h) => (
                  <li key={h.historie_id}>
                    <span className="timeline__dot" />
                    <div>
                      <p className="timeline__what">
                        {h.stav_od ? `${STAV_OBJEDNAVKY_LABEL[h.stav_od]} → ` : ""}
                        <strong>{STAV_OBJEDNAVKY_LABEL[h.stav_do]}</strong>
                      </p>
                      <p className="timeline__when">{formatUtcNaive(h.cas)}</p>
                      {h.poznamka ? <p className="timeline__note">{h.poznamka}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
