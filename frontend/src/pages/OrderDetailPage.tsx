import ProductImage from "../components/ProductImage";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { czk, fetchMyOrder, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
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
  const { addItem } = useCart();
  const location = useLocation();
  const cerstve = (location.state as { cerstve?: boolean } | null)?.cerstve ?? false;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [znovuProb, setZnovuProb] = useState(false);
  const [znovuStav, setZnovuStav] = useState<{ pridane: string[]; nepodarne: string[] } | null>(null);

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

  /**
   * Opakování nákupu (fáze 8A): zboží přidáme POJEDNODNĚ přes běžné košíkové
   * API – košík se nepřepíše, jen se přidá. Zadostátka hlídá backend (aktuální
   * zásoba i ceny), my jen reportujeme výsledek. Nikdy neodesíláme objednávku.
   */
  async function znovupridat() {
    if (!order || znovuProb) return;
    setZnovuProb(true);
    setZnovuStav(null);
    const pridane: string[] = [];
    const nepodarne: string[] = [];
    for (const p of order.polozky) {
      try {
        await addItem(p.parfem_id, p.pocet);
        pridane.push(p.nazev);
      } catch {
        nepodarne.push(p.nazev);
      }
    }
    setZnovuStav({ pridane, nepodarne });
    setZnovuProb(false);
  }

  return (
    <>
      {cerstve ? (
        <section className="hotovo" role="status" aria-labelledby="hotovo-titul">
          <h1 className="hotovo__titul" id="hotovo-titul">
            Děkujeme, Vaše objednávka je u nás.
          </h1>
          <p>
            Založili jsme objednávku <strong>#{order.objednavka_id}</strong> se stavem{" "}
            <strong>{STAV_OBJEDNAVKY_LABEL[order.stav]}</strong>. Celkem k úhradě{" "}
            <strong>{czk.format(order.celkova_cena)}</strong>, z toho doprava{" "}
            {czk.format(order.cena_dopravy)}.
          </p>
          <p className="hotovo__meta">
            Doprava: {order.doprava_nazev} ({order.dopravce_nazev}) · Platba:{" "}
            {order.platba ? METODA_PLATBY_LABEL[order.platba.metoda] : "bez evidence"} · Stav
            platby: {order.platba ? STAV_PLATBY_LABEL[order.platba.stav] : "—"}
          </p>
          <p className="hotovo__poznamka">
            Aktuální stav objednávky vždy uvidíte na této stránce ve stavovém vývoji níže.
            Školní demo neposílá e-maily ani nestrhává skutečné platby.
          </p>
          <div className="gate__actions">
            <Link to="/objednavky" className="btn btn--ghost">
              Moje objednávky
            </Link>
            <Link to="/" className="btn btn--gold">
              Zpět do katalogu
            </Link>
          </div>
        </section>
      ) : null}

      <div className="order">
        <div className="order__head">
          <div>
            <Link to="/objednavky" className="detail__back">
              ← Zpět na historii
            </Link>
            {cerstve ? (
              <h2 className="order__title">Objednávka #{order.objednavka_id}</h2>
            ) : (
              <h1 className="order__title">Objednávka #{order.objednavka_id}</h1>
            )}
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
            <p className="order__akce">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={znovupridat}
                disabled={znovuProb}
              >
                {znovuProb ? "Přidávám zboží do košíku…" : "Přidat zboží znovu do košíku"}
              </button>
            </p>
            {znovuStav ? (
              <p
                className={znovuStav.nepodarne.length > 0 ? "auth__info" : "banner banner--ok"}
                role="status"
              >
                {znovuStav.pridane.length > 0 ? (
                  <>
                    Do košíku jsme právě přidali {znovuStav.pridane.length}{" "}
                    {znovuStav.pridane.length === 1 ? "položku" : "položky"}: {znovuStav.pridane.join(", ")}.
                    {" "}
                    <Link to="/kosik">Jít do košíku</Link>
                  </>
                ) : (
                  <>Zboží se nepodařilo přidat – pravděpodobně ho není dostatek na skladě.</>
                )}
                {znovuStav.nepodarne.length > 0 ? (
                  <> Nepodařilo se přidat: {znovuStav.nepodarne.join(", ")} (nedostupné zboží).</>
                ) : null}
              </p>
            ) : null}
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
