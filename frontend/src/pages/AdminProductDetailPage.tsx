import { chybyProduktu } from "../adminValidation";
import AdminConfirm from "../components/AdminConfirm";
import ProductImage from "../components/ProductImage";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  adjustAdminStock,
  fetchAdminProduct,
  fetchBrands,
  fetchCategories,
  formatUtcNaive,
  updateAdminProduct,
} from "../api";
import { useAuth } from "../auth";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  TYP_POHYBU_LABEL,
  URCENI_LABEL,
  type AdminProduktDetail,
  type Brand,
  type Category,
  type Koncentrace,
} from "../types";

const KONCENTRACE: Koncentrace[] = ["EDC", "EDT", "EDP", "Parfum", "Extrait"];

export default function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, status } = useAuth();
  const [produkt, setProdukt] = useState<AdminProduktDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [znacky, setZnacky] = useState<Brand[]>([]);
  const [kategorie, setKategorie] = useState<Category[]>([]);

  // editační formulář katalogových atributů
  const [nazev, setNazev] = useState("");
  const [popis, setPopis] = useState("");
  const [cena, setCena] = useState("");
  const [objem, setObjem] = useState("");
  const [koncentrace, setKoncentrace] = useState<Koncentrace>("EDP");
  const [znackaId, setZnackaId] = useState("");
  const [kategorieId, setKategorieId] = useState("");
  const [formChyba, setFormChyba] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [chybyPoli, setChybyPoli] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // ruční skladová změna – vždy přes ledger s povinným důvodem
  const [zmena, setZmena] = useState("");
  const [dovod, setDovod] = useState("");
  const [skladChyba, setSkladChyba] = useState<string | null>(null);
  const [skladOk, setSkladOk] = useState<string | null>(null);
  const [potvrdit, setPotvrdit] = useState(false);
  const [skladPending, setSkladPending] = useState(false);

  const nacteni = useCallback(async () => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa produktu.");
      return;
    }
    try {
      const data = await fetchAdminProduct(numericId);
      setProdukt(data);
      setNazev(data.nazev);
      setPopis(data.popis ?? "");
      setCena(String(data.cena));
      setObjem(String(data.objem_ml));
      setKoncentrace(data.koncentrace);
      setZnackaId(String(data.znacka_id));
      setKategorieId(String(data.kategorie_id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Načtení produktu se nepovedlo.");
    }
  }, [id]);

  useEffect(() => {
    if (status === "authed" && isAdmin) nacteni().catch(() => undefined);
  }, [status, isAdmin, nacteni]);

  useEffect(() => {
    if (status !== "authed" || !isAdmin) return;
    const controller = new AbortController();
    Promise.all([fetchBrands(controller.signal), fetchCategories(controller.signal)])
      .then(([b, k]) => {
        setZnacky(b);
        setKategorie(k);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFormChyba("Nepodařilo se načíst značky a kategorie. Obnovte prosím stránku.");
      });
    return () => controller.abort();
  }, [status, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Detail produktu</h1>
        <p>Přístup pouze pro administrátory.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (error) return <ErrorBox error={error} onRetry={() => void nacteni()} />;
  if (!produkt) return <LoadingBox text="Načítám produkt…" />;

  const ulozit = async (e: FormEvent) => {
    e.preventDefault();
    setFormChyba(null);
    setFormOk(null);
    const chyby = chybyProduktu(nazev, cena, objem);
    setChybyPoli(chyby);
    if (Object.keys(chyby).length) return;
    setSaving(true);
    try {
      const cenaCislo = Number(cena.replace(",", "."));
      const objemCislo = Number(objem.replace(",", "."));
      const updated = await updateAdminProduct(produkt.parfem_id, {
        nazev: nazev.trim(),
        popis: popis.trim() || null,
        cena: cenaCislo,
        objem_ml: objemCislo,
        koncentrace,
        znacka_id: Number(znackaId),
        kategorie_id: Number(kategorieId),
      });
      setProdukt(updated);
      setFormOk("Změny byly uloženy. Ceny v dřívějších objednávkách zůstávají stejné.");
    } catch (e) {
      setFormChyba(e instanceof Error ? e.message : "Uložení se nepovedlo.");
    } finally {
      setSaving(false);
    }
  };

  const upravZasobu = async (e: FormEvent) => {
    e.preventDefault();
    setSkladChyba(null);
    setSkladOk(null);
    const zmenaCislo = Number(zmena);
    if (!Number.isInteger(zmenaCislo) || zmenaCislo === 0) {
      setSkladChyba("Zadejte celočíselnou změnu různou od nuly (kladná = naskladnění, záporná = vyskladnění).");
      return;
    }
    if (dovod.trim().length < 3) {
      setSkladChyba("Důvod změny je povinný (min. 3 znaky) – bez něj pohyb nevznikne.");
      return;
    }
    setPotvrdit(true);
  };

  const zapisZasobu = async () => {
    setPotvrdit(false);
    setSkladPending(true);
    try {
      const updated = await adjustAdminStock(produkt.parfem_id, {
        zmena: Number(zmena),
        dovod: dovod.trim(),
      });
      setProdukt(updated);
      setZmena("");
      setDovod("");
      setSkladOk(
        `Aktuální zásoba: ${updated.skladem} ks. Pohyb byl uložen.`,
      );
    } catch (e) {
      setSkladChyba(e instanceof Error ? e.message : "Změna zásoby se nepovedla.");
    } finally {
      setSkladPending(false);
    }
  };

  const zmenaBadge = (p: AdminProduktDetail) => {
    if (p.vyprodano) return <span className="badge badge--none">Vyprodáno</span>;
    if (p.nizka_zasoba) return <span className="badge badge--low">Nízká zásoba</span>;
    return <span className="badge badge--stock">Skladem</span>;
  };

  return (
    <>
      {potvrdit && <AdminConfirm title={Number(zmena) < 0 ? "Potvrdit vyskladnění" : "Potvrdit příjem"}
        description={`${produkt.nazev} · ${zmena} ks · ${dovod}`} action="Zapsat pohyb" danger={Number(zmena) < 0}
        onCancel={() => setPotvrdit(false)} onConfirm={() => void zapisZasobu()} />}
      <div className="admin__head">
        <Link to="/admin/produkty" className="detail__back">
          ← Zpět na produkty
        </Link>
        <h1 className="order__title">
          {produkt.znacka_nazev} {produkt.nazev}
          <span className="pill pill--odeslana">{URCENI_LABEL[produkt.urceni]}</span>
          {zmenaBadge(produkt)}
        </h1>
      </div>

      <div className="order__grid">
        <section className="order__block">
          <h2>Upravit katalogové údaje</h2>
          <p className="admin-form__note">
            Nová cena platí pouze pro budoucí nákupy. Zásobu upravíte ve formuláři pro sklad.</p>
          {formChyba ? (
            <p className="admin-form__error" role="alert">
              {formChyba}
            </p>
          ) : null}
          {formOk ? (
            <p className="admin-form__ok" role="status">
              {formOk}
            </p>
          ) : null}
          <form className="admin-form" onSubmit={ulozit}>
            <label className="field">
              <span>Název</span>
              <input aria-invalid={!!chybyPoli.nazev} value={nazev} onChange={(e) => setNazev(e.target.value)} required minLength={2} maxLength={120} />
              {chybyPoli.nazev && <small className="field__error" role="alert">{chybyPoli.nazev}</small>}
            </label>
            <div className="admin-form__row">
              <label className="field">
                <span>Značka</span>
                <select value={znackaId} onChange={(e) => setZnackaId(e.target.value)}>
                  {znacky.map((b) => (
                    <option key={b.znacka_id} value={b.znacka_id}>
                      {b.nazev}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Kategorie</span>
                <select value={kategorieId} onChange={(e) => setKategorieId(e.target.value)}>
                  {kategorie.map((k) => (
                    <option key={k.kategorie_id} value={k.kategorie_id}>
                      {k.nazev}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="admin-form__row">
              <label className="field">
                <span>Koncentrace</span>
                <select value={koncentrace} onChange={(e) => setKoncentrace(e.target.value as Koncentrace)}>
                  {KONCENTRACE.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Objem (ml)</span>
                <input aria-invalid={!!chybyPoli.objem} value={objem} onChange={(e) => setObjem(e.target.value)} required inputMode="decimal" />
                {chybyPoli.objem && <small className="field__error" role="alert">{chybyPoli.objem}</small>}
              </label>
            </div>
            <label className="field">
              <span>Cena (Kč)</span>
              <input aria-invalid={!!chybyPoli.cena} value={cena} onChange={(e) => setCena(e.target.value)} required inputMode="decimal" />
              {chybyPoli.cena && <small className="field__error" role="alert">{chybyPoli.cena}</small>}
            </label>
            <label className="field">
              <span>Popis (volitelný)</span>
              <textarea className="field__area" rows={3} value={popis} onChange={(e) => setPopis(e.target.value)} maxLength={4000} />
            </label>
            <div className="admin-form__actions">
              <button type="submit" className="btn btn--gold btn--sm" disabled={saving || skladPending || !znacky.length || !kategorie.length}>
                {saving ? "Ukládám…" : "Uložit změny"}
              </button>
            </div>
          </form>

          <h2>Poslední skladové pohyby</h2>
          {produkt.posledni_pohyby.length === 0 ? (
            <p className="order__muted">Zatím žádné pohyby – produkt zatím nikdo nemanipuloval.</p>
          ) : (
            <table className="admin-list order-table">
              <thead>
                <tr>
                  <th>Čas</th>
                  <th>Typ</th>
                  <th className="num">Změna</th>
                  <th className="num">Stav po</th>
                  <th>Poznámka</th>
                </tr>
              </thead>
              <tbody>
                {produkt.posledni_pohyby.map((p) => (
                  <tr key={p.pohyb_id}>
                    <td data-label="Čas">{formatUtcNaive(p.cas)}</td>
                    <td data-label="Typ">
                      <span className={`pill pill--${p.typ === "prodej" ? "nova" : p.typ === "prijem" ? "zaplacena" : p.typ === "vraceni" ? "odeslana" : "neaktivni"}`}>
                        {TYP_POHYBU_LABEL[p.typ]}
                      </span>
                    </td>
                    <td data-label="Změna" className="num">{p.zmena > 0 ? `+${p.zmena}` : p.zmena}</td>
                    <td data-label="Stav po" className="num">{p.stav_po}</td>
                    <td data-label="Poznámka">
                      {p.poznamka ?? "—"}
                      {p.uzivatel_email ? <span className="muted"> · {p.uzivatel_email}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="admin-form__note">
            <Link to={`/admin/sklad?parfem_id=${produkt.parfem_id}`}>
              Zobrazit všechny pohyby u tohoto produktu →
            </Link>
          </p>
        </section>

        <aside className="order__side">
          <section className="order__block">
            <div className="admin-photo">
              <ProductImage productId={produkt.parfem_id} brand={produkt.znacka_nazev} name={produkt.nazev} />
            </div>
            <h2>Stav skladu</h2>
            <dl className="admin-kv">
              <dt>Skladem</dt>
              <dd>{produkt.skladem} ks</dd>
              <dt>Kategorie</dt>
              <dd>{produkt.kategorie_nazev} ({URCENI_LABEL[produkt.kategorie.urceni]})</dd>
              <dt>Značka</dt>
              <dd>{produkt.znacka_nazev}</dd>
              <dt>Hodnocení</dt>
              <dd>{produkt.hodnoceni !== null ? `${produkt.hodnoceni.toFixed(1)} / 5` : "zatím nehodnoceno"}</dd>
              <dt>Produkt</dt>
              <dd>#{produkt.parfem_id}</dd>
            </dl>
          </section>

          <section className="order__block">
            <h2>Ruční změna zásoby</h2>
            <p className="admin-form__note">
              Pro příjem zadejte kladný počet kusů, pro výdej záporný. Uveďte důvod změny.</p>
            {skladChyba ? (
              <p className="admin-form__error" role="alert">
                {skladChyba}
              </p>
            ) : null}
            {skladOk ? (
              <p className="admin-form__ok" role="status">
                {skladOk}
              </p>
            ) : null}
            <form className="admin-form" onSubmit={upravZasobu}>
              <label className="field">
                <span>Změna zásoby v kusech</span>
                <input value={zmena} onChange={(e) => setZmena(e.target.value)} required type="number" step="1" min="-65535" max="65535" placeholder="např. 10 nebo −3" />
              </label>
              <label className="field">
                <span>Důvod (povinný)</span>
                <input value={dovod} onChange={(e) => setDovod(e.target.value)} required maxLength={255} placeholder="např. naskladnění od dodavatele, inventurní korekce" />
              </label>
              <div className="admin-form__actions">
                <button type="submit" className="btn btn--gold btn--sm" disabled={skladPending || saving}>
                  {skladPending ? "Zapisuji…" : "Zapsat pohyb"}
                </button>
              </div>
            </form>
          </section>

          <section className="order__block">
            <h2>Pro zákazníky</h2>
            <p className="order__muted">
              Detail produktu vidí zákazníci na adrese <Link to={`/produkt/${produkt.parfem_id}`}>/produkt/{produkt.parfem_id}</Link>.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
