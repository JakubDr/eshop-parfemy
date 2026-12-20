import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { czk, createOrder, fetchShipping, novyIdempotencyKlic } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { LoadingBox } from "../components/Status";
import { METODA_PLATBY_LABEL, type MetodaPlatby, type ShippingMethod } from "../types";

const PLATBY = Object.keys(METODA_PLATBY_LABEL) as MetodaPlatby[];

export default function CheckoutPage() {
  const { status } = useAuth();
  const { cart, loading, busy, clear } = useCart();
  const navigate = useNavigate();

  const [shipping, setShipping] = useState<ShippingMethod[] | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [dopravaId, setDopravaId] = useState<number | null>(null);
  const [platba, setPlatba] = useState<MetodaPlatby>("platebni_karta");
  const [adresa, setAdresa] = useState({ ulice: "", mesto: "", psc: "", zeme: "CZ" });
  const [poznamka, setPoznamka] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // idempotency klíč vygenerován JEDNOU na mount – opakované odeslání téhož
  // formuláře (po chybě či síti) backend vrátí tutéž objednávku, ne duplikát.
  const klic = useMemo(() => novyIdempotencyKlic(), []);

  const set = (key: keyof typeof adresa) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setAdresa((a) => ({ ...a, [key]: e.target.value }));

  useEffect(() => {
    const controller = new AbortController();
    fetchShippingSafe(controller.signal);
    return () => controller.abort();
  }, []);

  async function fetchShippingSafe(signal: AbortSignal) {
    try {
      const res = await fetchShipping(signal);
      setShipping(res);
      if (res.length > 0) setDopravaId((cur) => cur ?? res[0].doprava_id);
    } catch (e) {
      setShippingError(e instanceof Error ? e.message : "Načtení dopravy se nepovedlo.");
    }
  }

  if (status !== "authed") {
    return (
      <div className="gate">
        <h1>Checkout</h1>
        <p>Než dokončíš nákup, musíš být přihlášený.</p>
        <Link to="/prihlaseni" state={{ z: "/checkout" }} className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (loading && cart.polozky.length === 0) return <LoadingBox text="Připravuji checkout…" />;

  if (cart.polozky.length === 0) {
    return (
      <div className="gate">
        <h1>Košík je prázdný</h1>
        <p>Není co kupovat – vrať se do katalogu.</p>
        <Link to="/" className="btn btn--gold">
          Do katalogu
        </Link>
      </div>
    );
  }

  const zbrana = shipping?.find((s) => s.doprava_id === dopravaId);
  const celkem = cart.celkem_cena + (zbrana?.cena ?? 0);

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (dopravaId === null) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const detail = await createOrder({
        dorucovaci_ulice: adresa.ulice.trim(),
        dorucovaci_mesto: adresa.mesto.trim(),
        dorucovaci_psc: adresa.psc.trim(),
        dorucovaci_zeme: adresa.zeme.trim().toUpperCase() || "CZ",
        doprava_id: dopravaId,
        platba_metoda: platba,
        idempotency_klic: klic,
        poznamka: poznamka.trim() || null,
      });
      clear();
      navigate(`/objednavka/${detail.objednavka_id}`, { state: { cerstve: true } });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Objednávku se nepodařilo vytvořit.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="checkout">
      <div className="page-head">
        <div>
          <h1>Checkout</h1>
          <p>
            Ceny produktů i dopravy drží backend. Klíč objednávky: <code>{klic.slice(0, 8)}…</code>
          </p>
        </div>
      </div>

      {submitError ? <p className="auth__error">{submitError}</p> : null}

      <form className="checkout__grid" onSubmit={odeslat}>
        <div className="checkout__form">
          <fieldset className="fs">
            <legend className="fs__legend">1 · Dodací adresa</legend>
            <label className="field">
              <span>Ulice a č.p.</span>
              <input value={adresa.ulice} onChange={set("ulice")} required minLength={2} maxLength={120} autoComplete="street-address" />
            </label>
            <div className="form__row">
              <label className="field">
                <span>Město</span>
                <input value={adresa.mesto} onChange={set("mesto")} required minLength={2} maxLength={80} autoComplete="address-level2" />
              </label>
              <label className="field">
                <span>PSČ</span>
                <input value={adresa.psc} onChange={set("psc")} required minLength={2} maxLength={10} autoComplete="postal-code" />
              </label>
            </div>
            <label className="field">
              <span>Země (kód)</span>
              <input value={adresa.zeme} onChange={set("zeme")} required maxLength={2} pattern="[A-Za-z]{2}" />
            </label>
          </fieldset>

          <fieldset className="fs">
            <legend className="fs__legend">2 · Doprava</legend>
            {shippingError ? <p className="auth__error">{shippingError}</p> : null}
            {!shipping && !shippingError ? <LoadingBox text="Načítám způsoby dopravy…" /> : null}
            {shipping ? (
              <div className="ship">
                {shipping.map((s) => (
                  <label className={`ship__opt ${dopravaId === s.doprava_id ? "is-active" : ""}`} key={s.doprava_id}>
                    <input
                      type="radio"
                      name="doprava"
                      value={s.doprava_id}
                      checked={dopravaId === s.doprava_id}
                      onChange={() => setDopravaId(s.doprava_id)}
                    />
                    <span className="ship__body">
                      <span className="ship__name">{s.nazev}</span>
                      <span className="ship__meta">
                        {s.dopravce_nazev} · ~{s.odhad_dni} d{
                          s.sledovani ? " · sledovatelné" : ""
                        }{s.dobirka ? " · dobírka" : ""}
                      </span>
                    </span>
                    <span className="ship__price">{czk.format(s.cena)}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </fieldset>

          <fieldset className="fs">
            <legend className="fs__legend">3 · Platba</legend>
            <label className="field">
              <span>Způsob platby</span>
              <select value={platba} onChange={(e) => setPlatba(e.target.value as MetodaPlatby)}>
                {PLATBY.map((m) => (
                  <option key={m} value={m}>
                    {METODA_PLATBY_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
            <p className="fs__note">
              Peníze reálně nestrháváme – objednávka vznikne se stavem „čeká na
              zaplacení“ a ADMIN ji až po obdržení platby označí za zaplacenou.
            </p>
          </fieldset>

          <fieldset className="fs">
            <legend className="fs__legend">4 · Komentář (volitelné)</legend>
            <textarea className="field__area" value={poznamka} onChange={(e) => setPoznamka(e.target.value)} maxLength={500} rows={3} placeholder="např. preferovaný čas doručení" />
          </fieldset>
        </div>

        <aside className="checkout__summary">
          <h3>Objednávka</h3>
          <ul className="mini">
            {cart.polozky.map((item) => (
              <li key={item.polozka_id}>
                <span>
                  {item.pocet}× {item.nazev}
                </span>
                <span>{czk.format(item.soucet)}</span>
              </li>
            ))}
          </ul>
          <dl className="totals">
            <div>
              <dt>Zboží</dt>
              <dd>{czk.format(cart.celkem_cena)}</dd>
            </div>
            <div>
              <dt>Doprava</dt>
              <dd>{zbrana ? czk.format(zbrana.cena) : "—"}</dd>
            </div>
          </dl>
          <p className="cart__grand">
            <span>Celkem k úhradě</span>
            <strong>{czk.format(celkem)}</strong>
          </p>
          <button type="submit" className="btn btn--gold btn--block" disabled={submitting || busy || dopravaId === null}>
            {submitting ? "Odesílám…" : "Vytvořit objednávku"}
          </button>
          <p className="checkout__fine">
            Odesláním souhlasíš s vytvořením objednávky. Opětovné kliknutí
            nevytvoří duplikát (stejný idempotency klíč).
          </p>
          <Link to="/kosik" className="btn btn--ghost btn--block">
            ← Zpět na košík
          </Link>
        </aside>
      </form>
    </div>
  );
}
