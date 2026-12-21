import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, czk, createOrder, fetchShipping, novyIdempotencyKlic } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { odhadDodani } from "../cz";
import { LoadingBox } from "../components/Status";
import ProductImage from "../components/ProductImage";
import { chybyZAdresy, validujAdresu, type ChybyPoli } from "../validation";
import { METODA_PLATBY_LABEL, type MetodaPlatby, type ShippingMethod } from "../types";

const PLATBY = Object.keys(METODA_PLATBY_LABEL) as MetodaPlatby[];

const ADRESA_PORADI = ["ulice", "mesto", "psc", "zeme"] as const;
type AdresaPole = (typeof ADRESA_PORADI)[number];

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
  const [chyby, setChyby] = useState<ChybyPoli>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const refs = useRef({
    ulice: null as HTMLInputElement | null,
    mesto: null as HTMLInputElement | null,
    psc: null as HTMLInputElement | null,
    zeme: null as HTMLInputElement | null,
  });

  // idempotency klíč vygenerován JEDNOU na mount – opakované odeslání téhož
  // formuláře (po chybě či síti) backend vrátí tutéž objednávku, ne duplikát.
  // Uživateli ho nikdy neukazujeme – je to interní ochrana, ne údaje k vyplnění.
  const klic = useMemo(() => novyIdempotencyKlic(), []);

  const set = (key: AdresaPole) => (e: React.ChangeEvent<HTMLInputElement>) =>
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
      if (signal.aborted) return; // odchozí stránka – nejde o chybu uživatele
      setShippingError(
        e instanceof Error ? e.message : "Způsoby dopravy se nepodařilo načíst.",
      );
    }
  }

  if (status !== "authed") {
    return (
      <div className="gate">
        <h1>Dokončení nákupu</h1>
        <p>Než dokončíte nákup, musíte se přihlásit.</p>
        <Link to="/prihlaseni" state={{ z: "/checkout" }} className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (loading && cart.polozky.length === 0) return <LoadingBox text="Připravuji dokončení nákupu…" />;

  if (cart.polozky.length === 0) {
    return (
      <div className="gate">
        <h1>Košík je prázdný</h1>
        <p>Není co kupovat – vraťte se do katalogu a něco si vyberte.</p>
        <Link to="/" className="btn btn--gold">
          Do katalogu
        </Link>
      </div>
    );
  }

  const doprava = shipping?.find((s) => s.doprava_id === dopravaId);
  const celkem = doprava ? cart.celkem_s_dopravou?.[doprava.doprava_id] : undefined;
  const platby = PLATBY.filter((m) => m !== "dobirka" || doprava?.dobirka);

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return; // zamezit dvojím odeslání
    const vysledek = validujAdresu(adresa);
    setChyby(vysledek);
    if (Object.keys(vysledek).length > 0) {
      setSubmitError(null);
      const prvni = ADRESA_PORADI.find((pole) => vysledek[pole]);
      if (prvni) refs.current[prvni]?.focus();
      return;
    }
    if (dopravaId === null || celkem === undefined) {
      setSubmitError("Vyberte prosím způsob dopravy.");
      return;
    }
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
      // Hodnoty zůstávají v formuláři – uživatel opraví jen chybné pole.
      if (err instanceof ApiError && err.status === 422) {
        const mapovane = chybyZAdresy(err);
        if (mapovane) {
          const { [""]: obecna, ...pole } = mapovane;
          setChyby(pole);
          setSubmitError(obecna ?? null);
          const prvni = ADRESA_PORADI.find((pole2) => pole[pole2]);
          if (prvni) refs.current[prvni]?.focus();
        } else {
          setSubmitError("Zkontrolujte prosím zadaná data v formuláři.");
        }
      } else {
        setSubmitError(err instanceof Error ? err.message : "Objednávku se nepodařilo vytvořit.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="checkout">
      <div className="page-head">
        <div>
          <h1>Dokončení nákupu</h1>
          <p>Zkontrolujte výběr zboží, dopravy a platby. Všechny ceny bereme z aktuální nabídky.</p>
        </div>
      </div>

      {submitError ? (
        <p className="auth__error" role="alert">
          {submitError}
        </p>
      ) : null}

      <form className="checkout__grid" onSubmit={odeslat} noValidate>
        <div className="checkout__form">
          <fieldset className="fs">
            <legend className="fs__legend">1 · Dodací adresa</legend>
            <label className={`field ${chyby.ulice ? "field--invalid" : ""}`} htmlFor="co-ulice">
              <span>Ulice a číslo popisné</span>
              <input
                id="co-ulice"
                ref={(el) => {
                  refs.current.ulice = el;
                }}
                value={adresa.ulice}
                onChange={set("ulice")}
                maxLength={120}
                autoComplete="street-address"
                aria-invalid={chyby.ulice ? true : undefined}
                aria-describedby={chyby.ulice ? "co-ulice-popis" : undefined}
              />
              {chyby.ulice ? (
                <small className="field__error" id="co-ulice-popis">
                  {chyby.ulice}
                </small>
              ) : null}
            </label>
            <div className="form__row">
              <label className={`field ${chyby.mesto ? "field--invalid" : ""}`} htmlFor="co-mesto">
                <span>Město</span>
                <input
                  id="co-mesto"
                  ref={(el) => {
                    refs.current.mesto = el;
                  }}
                  value={adresa.mesto}
                  onChange={set("mesto")}
                  maxLength={80}
                  autoComplete="address-level2"
                  aria-invalid={chyby.mesto ? true : undefined}
                  aria-describedby={chyby.mesto ? "co-mesto-popis" : undefined}
                />
                {chyby.mesto ? (
                  <small className="field__error" id="co-mesto-popis">
                    {chyby.mesto}
                  </small>
                ) : null}
              </label>
              <label className={`field ${chyby.psc ? "field--invalid" : ""}`} htmlFor="co-psc">
                <span>PSČ</span>
                <input
                  id="co-psc"
                  ref={(el) => {
                    refs.current.psc = el;
                  }}
                  value={adresa.psc}
                  onChange={set("psc")}
                  maxLength={10}
                  autoComplete="postal-code"
                  aria-invalid={chyby.psc ? true : undefined}
                  aria-describedby={chyby.psc ? "co-psc-popis" : undefined}
                />
                {chyby.psc ? (
                  <small className="field__error" id="co-psc-popis">
                    {chyby.psc}
                  </small>
                ) : null}
              </label>
            </div>
            <label className={`field ${chyby.zeme ? "field--invalid" : ""}`} htmlFor="co-zeme">
              <span>Země (kód)</span>
              <input
                id="co-zeme"
                ref={(el) => {
                  refs.current.zeme = el;
                }}
                value={adresa.zeme}
                onChange={set("zeme")}
                maxLength={2}
                aria-invalid={chyby.zeme ? true : undefined}
                aria-describedby={chyby.zeme ? "co-zeme-popis" : undefined}
              />
              {chyby.zeme ? (
                <small className="field__error" id="co-zeme-popis">
                  {chyby.zeme}
                </small>
              ) : null}
            </label>
          </fieldset>

          <fieldset className="fs">
            <legend className="fs__legend">2 · Doprava</legend>
            {shippingError ? (
              <p className="auth__error" role="alert">
                {shippingError}
              </p>
            ) : null}
            {!shipping && !shippingError ? <LoadingBox text="Načítám způsoby dopravy…" /> : null}
            {shipping?.length === 0 ? <p role="alert">Žádný způsob dopravy není dostupný.</p> : null}
            {shipping ? (
              <div className="ship">
                {shipping.map((s) => (
                  <label
                    className={`ship__opt ${dopravaId === s.doprava_id ? "is-active" : ""}`}
                    key={s.doprava_id}
                  >
                    <input
                      type="radio"
                      name="doprava"
                      value={s.doprava_id}
                      checked={dopravaId === s.doprava_id}
                      onChange={() => {
                        setDopravaId(s.doprava_id);
                        if (!s.dobirka && platba === "dobirka") setPlatba("platebni_karta");
                      }}
                    />
                    <span className="ship__body">
                      <span className="ship__name">{s.nazev}</span>
                      <span className="ship__meta">
                        {s.dopravce_nazev} · {odhadDodani(s.odhad_dni)}
                        {s.sledovani ? " · sledovatelné" : ""}
                        {s.dobirka ? " · možnost dobírky" : ""}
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
            <label className="field" htmlFor="co-platba">
              <span>Způsob platby</span>
              <select
                id="co-platba"
                value={platba}
                onChange={(e) => setPlatba(e.target.value as MetodaPlatby)}
              >
                {platby.map((m) => (
                  <option key={m} value={m}>
                    {METODA_PLATBY_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
            <p className="fs__note">
              Peníze reálně nestrháváme – objednávka vznikne se stavem „čeká na
              zaplacení“ a administrátor ji až po obdržení platby označí za
              zaplacenou. Toto je školní demo bez platební brány.
            </p>
          </fieldset>

          <fieldset className="fs">
            <legend className="fs__legend">4 · Komentář (volitelné)</legend>
            <label className="field" htmlFor="co-poznamka">
              <span>Poznámka k objednávce</span>
              <textarea
                id="co-poznamka"
                className="field__area"
                value={poznamka}
                onChange={(e) => setPoznamka(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="např. preferovaný čas doručení"
              />
            </label>
          </fieldset>
        </div>

        <aside className="checkout__summary">
          <h3>Vaše objednávka</h3>
          <ul className="mini">
            {cart.polozky.map((item) => (
              <li key={item.polozka_id}>
                <span className="mini__thumb" aria-hidden="true">
                  <ProductImage productId={item.parfem_id} brand={item.znacka_nazev} name={item.nazev} />
                </span>
                <span className="mini__name">
                  {item.pocet}× {item.nazev}
                </span>
                <span className="mini__price">{czk.format(item.soucet)}</span>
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
              <dd>{doprava ? czk.format(doprava.cena) : "—"}</dd>
            </div>
          </dl>
          {doprava && celkem === undefined && (
            <p role="alert">Celkovou cenu se nepodařilo načíst. Obnovte prosím stránku.</p>
          )}
          <p className="cart__grand">
            <span>Celkem k úhradě</span>
            <strong>{celkem === undefined ? "—" : czk.format(celkem)}</strong>
          </p>
          <button
            type="submit"
            className="btn btn--gold btn--block"
            disabled={submitting || busy || celkem === undefined}
          >
            {submitting ? "Odesílám objednávku…" : "Vytvořit objednávku"}
          </button>
          <p className="checkout__fine">
            Pokud objednávku odešlete opakovaně (například po výpadku sítě),
            vznikne vždy jen jedna – na opakování pamatujeme.
          </p>
          <Link to="/kosik" className="btn btn--ghost btn--block">
            ← Zpět na košík
          </Link>
        </aside>
      </form>
    </div>
  );
}
