import ProductImage from "../components/ProductImage";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { czk, detailHosta, fetchMyOrder, formatUtcNaive } from "../api";
import { cetnost } from "../cz";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  METODA_PLATBY_LABEL,
  STAV_OBJEDNAVKY_LABEL,
  STAV_PLATBY_LABEL,
  type OrderDetail,
} from "../types";

export default function OrderDetailPage({ host = false }: { host?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const { status } = useAuth();
  const { addItem } = useCart();
  const location = useLocation();
  const cerstve = (location.state as { cerstve?: boolean } | null)?.cerstve ?? false;

  const aktivni = useRef(false);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [znovuProb, setZnovuProb] = useState(false);
  const [znovuStav, setZnovuStav] = useState<{ pridane: string[]; nepodarne: string[] } | null>(null);

  useEffect(() => {
    if (!host && status !== "authed") return;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa objednávky.");
      return;
    }
    const controller = new AbortController();
    aktivni.current = true;
    setOrder(null);
    setZnovuStav(null);
    setError(null);
    (host ? detailHosta : fetchMyOrder)(numericId, controller.signal)
      .then(setOrder)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => { aktivni.current = false; controller.abort(); };
  }, [status, id, reload, host]);

  if (!host && status !== "authed") {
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

  // Košíkové API ověří aktuální cenu i dostupnost každé položky.
  async function znovupridat() {
    if (!order || znovuProb) return;
    setZnovuProb(true);
    setZnovuStav(null);
    const pridane: string[] = [];
    const nepodarne: string[] = [];
    for (const p of order.polozky) {
      if (!aktivni.current) return;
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
            <strong>{STAV_OBJEDNAVKY_LABEL[order.stav]}</strong>. Celková cena{" "}
            <strong>{czk.format(order.celkova_cena)}</strong>, z toho doprava{" "}
            {czk.format(order.cena_dopravy)}.
          </p>
          <p className="hotovo__meta">
            Doprava: {order.misto?.nazev ?? order.doprava_nazev} ({order.dopravce_nazev}) · Platba:{" "}
            {order.platba ? METODA_PLATBY_LABEL[order.platba.metoda] : "bez evidence"} · Stav
            platby: {order.platba ? STAV_PLATBY_LABEL[order.platba.stav] : "—"}
          </p>
          <p className="hotovo__poznamka">
            {host && "Potvrzení je dostupné v tomto prohlížeči nejvýše hodinu. "}
            Jde o školní ukázku. Žádné peníze Vám nestrhneme.
          </p>
          <div className="gate__actions">
            {!host && <Link to="/objednavky" className="btn btn--ghost">
              Moje objednávky
            </Link>}
            <Link to="/" className="btn btn--ghost">
              Zpět do katalogu
            </Link>
          </div>
        </section>
      ) : null}

      {order.rezervace_do && order.stav === "nova" && <div className="demo-page__pruh rezervace">
        <span>Rezervace do {formatUtcNaive(order.rezervace_do)}. Žádné peníze neposílejte.</span>
        {order.lze_simulovat && <Link className="btn btn--gold" to="platba">Simulovat platbu</Link>}
      </div>}
      <div className="order">
        <div className="order__head">
          <div>
            {!host && <Link to="/objednavky" className="detail__back">
              ← Zpět na historii
            </Link>}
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
                    <strong>Celková cena</strong>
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
                    Do košíku jsme právě přidali {cetnost(znovuStav.pridane.length, "položku", "položky", "položek")}: {znovuStav.pridane.join(", ")}.
                    {" "}
                    <Link to="/kosik">Jít do košíku</Link>
                  </>
                ) : (
                  <>Zkontrolujte prosím obsah košíku.</>
                )}
                {znovuStav.nepodarne.length > 0 ? (
                  <> Nepodařilo se přidat: {znovuStav.nepodarne.join(", ")}.</>
                ) : null}
              </p>
            ) : null}
          </section>

          <aside className="order__side">
            <section className="order__block">
              <h2>{order.misto ? "Místo vyzvednutí" : "Dodací adresa"}</h2>
              <p className="order__addr">
                {order.kontakt && <>{order.kontakt.jmeno} {order.kontakt.prijmeni}<br />
                {order.kontakt.email}<br />{order.kontakt.telefon && <>{order.kontakt.telefon}<br /></>}</>}
              {order.misto && <strong>{order.misto.nazev}<br /></strong>}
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
              <h2>{order.simulace ? "Demo platba" : "Platba"}</h2>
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
                    <p className="order__muted">{order.simulace ? "Úspěšná simulace" : "Zaplaceno"} {formatUtcNaive(order.platba.datum_platby)}</p>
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
                        {h.stav_od && h.stav_od !== h.stav_do ? `${STAV_OBJEDNAVKY_LABEL[h.stav_od]} → ` : ""}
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
