import AdminConfirm from "../components/AdminConfirm";
import ProductImage from "../components/ProductImage";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { czk, fetchAdminOrder, formatUtcNaive, updateOrderStatus } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  METODA_PLATBY_LABEL,
  POVOLENE_PRECHODY,
  STAV_OBJEDNAVKY_LABEL,
  STAV_PLATBY_LABEL,
  type AdminOrderDetail,
  type StavObjednavky,
} from "../types";

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, status } = useAuth();
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [cil, setCil] = useState<StavObjednavky | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState<StavObjednavky | null>(null);

  const nacteni = useCallback(async () => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa objednávky.");
      return;
    }
    try {
      setOrder(await fetchAdminOrder(numericId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Načtení objednávky se nepovedlo.");
    }
  }, [id]);

  useEffect(() => {
    if (status === "authed" && isAdmin) nacteni().catch(() => undefined);
  }, [status, isAdmin, nacteni]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Administrace objednávky</h1>
        <p>Přístup pouze pro administrátory.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox error={error} onRetry={() => void nacteni()} />;
  if (!order) return <LoadingBox text="Načítám objednávku…" />;

  const prechody = POVOLENE_PRECHODY[order.stav].filter(kam => !order.simulace || kam !== "zaplacena");

  const zmenStav = async (kam: StavObjednavky) => {
    setActionError(null);
    setPending(kam);
    try {
      const updated = await updateOrderStatus(order.objednavka_id, kam, note.trim() || null);
      setOrder(updated);
      setNote("");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Změna stavu se nepovedla.");
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      {cil && <AdminConfirm
        title={`Objednávka #${order.objednavka_id} · ${STAV_OBJEDNAVKY_LABEL[cil]}`}
        description={cil === "stornovana"
          ? "Storno je nevratné. Zboží se vrátí na sklad. Případná úhrada se označí jako vrácená, peníze se automaticky neodesílají."
          : cil === "zaplacena" ? `Potvrďte přijetí platby ${czk.format(order.celkova_cena)}.`
          : "Po potvrzení už nebude možné objednávku stornovat."}
        danger={cil === "stornovana"} action={cil === "stornovana" ? "Stornovat objednávku" : "Potvrdit změnu"}
        onCancel={() => setCil(null)} onConfirm={() => { setCil(null); void zmenStav(cil); }}
      />}
      <div className="admin__head">
        <Link to="/admin/objednavky" className="detail__back">
          ← Zpět na objednávky
        </Link>
        <h1 className="order__title">
          Objednávka #{order.objednavka_id}
          <span className={`pill pill--${order.stav}`}>{STAV_OBJEDNAVKY_LABEL[order.stav]}</span>
        </h1>
      </div>

      <div className="order__grid">
        <section className="order__block">
          <h2>Zboží</h2>
          <table className="order-table order-table--items">
            <thead>
              <tr>
                <th>Produkt</th>
                <th className="num">Kusů</th>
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
                    <Link to={`/admin/produkty/${p.parfem_id}`}><strong>{p.znacka_nazev}</strong> {p.nazev}</Link>
                    <div className="muted">{czk.format(p.cena_za_kus)} / ks</div>
                  </td>
                  <td className="num"><span aria-hidden="true">Počet kusů</span>{p.pocet}</td>
                  <td className="num"><span aria-hidden="true">Součet</span>{czk.format(p.soucet)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Doprava – {order.doprava_nazev}</td>
                <td />
                <td className="num">{czk.format(order.cena_dopravy)}</td>
              </tr>
              <tr>
                <td>
                  <strong>Celkem</strong>
                </td>
                <td />
                <td className="num">
                  <strong>{czk.format(order.celkova_cena)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>

          <h2>Historie stavů</h2>
          <ol className="timeline">
            {order.historie.map((h) => (
              <li key={h.historie_id}>
                <span className="timeline__dot" />
                <div>
                  <p className="timeline__what">
                    {h.stav_od && h.stav_od !== h.stav_do ? `${STAV_OBJEDNAVKY_LABEL[h.stav_od]} → ` : ""}
                    <strong>{STAV_OBJEDNAVKY_LABEL[h.stav_do]}</strong>
                  </p>
                  <p className="timeline__when">
                    {formatUtcNaive(h.cas)}
                    {h.uzivatel_id ? ` · uživatel #${h.uzivatel_id}` : ""}
                  </p>
                  {h.poznamka ? <p className="timeline__note">{h.poznamka}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="order__side">
          <section className="order__block">
            <h2>{order.host ? "Nákup bez registrace" : order.kontakt ? "Zákaznický účet" : "Zákazník"}</h2>
            {order.host ? <p>Host bez registrace</p> : order.zakaznik ? (
              <>
                <p className="order__muted">
                  <strong>
                    <Link to={`/admin/zakaznici/${order.zakaznik.zakaznik_id}`}>
                      {order.zakaznik.jmeno} {order.zakaznik.prijmeni}
                    </Link>
                  </strong>{" "}
                  <span className={`pill ${order.zakaznik.aktivni ? "pill--zaplacena" : "pill--neaktivni"}`}>
                    {order.zakaznik.aktivni ? "aktivní" : "neaktivní"}
                  </span>
                </p>
                <p className="order__muted">{order.zakaznik.email}</p>
                {order.zakaznik.telefon ? <p className="order__muted">Telefon: {order.zakaznik.telefon}</p> : null}
              </>
            ) : (
              <p className="order__muted">Zákazník #{order.zakaznik_id} nemá dohledaný profil.</p>
            )}
            <p className="order__muted">
              <strong>Doručení:</strong>
            </p>
            <p className="order__addr">
              {order.kontakt && <>{order.kontakt.jmeno} {order.kontakt.prijmeni}<br />
                {order.kontakt.email}<br />{order.kontakt.telefon && <>{order.kontakt.telefon}<br /></>}</>}
              {order.misto && <strong>{order.misto.nazev}<br /></strong>}
              {order.dorucovaci_ulice}
              <br />
              {order.dorucovaci_psc} {order.dorucovaci_mesto} · {order.dorucovaci_zeme}
            </p>
            <p className="order__muted">
              Dopravce: {order.dopravce_nazev}
              {order.tracking_kod ? ` · sledovací kód: ${order.tracking_kod}` : ""}
            </p>
            {order.poznamka ? <p className="order__note">Komentář zákazníka: {order.poznamka}</p> : null}
          </section>

          <section className="order__block">
            <h2>Platba</h2>
            {order.platba ? (
              <p className="order__muted">
                {order.rezervace_do && order.stav === "nova" && <>Rezervace do {formatUtcNaive(order.rezervace_do)}<br /></>}
                {order.simulace && "Simulace · "}{METODA_PLATBY_LABEL[order.platba.metoda]} · {czk.format(order.platba.castka)} ·{" "}
                {STAV_PLATBY_LABEL[order.platba.stav]}
              </p>
            ) : (
              <p className="order__muted">bez platební evidence</p>
            )}
          </section>

          <section className="order__block admin__status">
            <h2>Změna stavu</h2>
            {actionError && <p className="admin-form__error" role="alert">{actionError}</p>}
            {prechody.length === 0 ? (
              <p className="order__muted">Tato objednávka je v koncovém stavu – už ji nelze měnit.</p>
            ) : (
              <>
                <label className="field">
                  <span>Poznámka pro zákazníka (volitelná)</span>
                  <textarea className="field__area" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} placeholder="důvod změny, např. peníze připsány" />
                </label>
                <div className="admin__actions">
                  {prechody.map((kam) => (
                    <button
                      key={kam}
                      type="button"
                      className={`btn ${kam === "stornovana" ? "btn--danger" : "btn--gold"} btn--sm`}
                      onClick={() => setCil(kam)}
                      disabled={pending !== null}
                    >
                      {pending === kam ? "…" : `→ ${STAV_OBJEDNAVKY_LABEL[kam]}`}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
