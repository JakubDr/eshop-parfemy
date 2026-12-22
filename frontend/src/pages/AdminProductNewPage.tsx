import { chybyProduktu } from "../adminValidation";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createAdminProduct, fetchBrands, fetchCategories } from "../api";
import { useAuth } from "../auth";
import { LoadingBox } from "../components/Status";
import type { Brand, Category, Koncentrace } from "../types";

const KONCENTRACE: Koncentrace[] = ["EDC", "EDT", "EDP", "Parfum", "Extrait"];

export default function AdminProductNewPage() {
  const { isAdmin, status } = useAuth();
  const navigate = useNavigate();

  const [znacky, setZnacky] = useState<Brand[] | null>(null);
  const [kategorie, setKategorie] = useState<Category[] | null>(null);
  const [nazev, setNazev] = useState("");
  const [popis, setPopis] = useState("");
  const [cena, setCena] = useState("");
  const [objem, setObjem] = useState("50");
  const [koncentrace, setKoncentrace] = useState<Koncentrace>("EDP");
  const [znackaId, setZnackaId] = useState("");
  const [kategorieId, setKategorieId] = useState("");
  const [pocetniZasoba, setPocetniZasoba] = useState("0");
  const [chyba, setChyba] = useState<string | null>(null);
  const [chybyPoli, setChybyPoli] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status !== "authed" || !isAdmin) return;
    const controller = new AbortController();
    Promise.all([fetchBrands(controller.signal), fetchCategories(controller.signal)])
      .then(([b, k]) => {
        setZnacky(b);
        setKategorie(k);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChyba("Nepodařilo se načíst značky a kategorie. Obnovte prosím stránku.");
      });
    return () => controller.abort();
  }, [status, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Nový produkt</h1>
        <p>Produkty přidávají pouze administrátoři.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  if (!znacky || !kategorie) {
    return chyba ? (
      <p className="auth__error" role="alert">
        {chyba}
      </p>
    ) : (
      <LoadingBox text="Načítám značky a kategorie…" />
    );
  }

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setChyba(null);
    const cenaCislo = Number(cena.replace(",", "."));
    const objemCislo = Number(objem.replace(",", "."));
    const zasobaCislo = Number(pocetniZasoba);
    const chyby = chybyProduktu(nazev, cena, objem, pocetniZasoba);
    setChybyPoli(chyby);
    if (Object.keys(chyby).length) return;
    setSaving(true);
    try {
      const created = await createAdminProduct({
        nazev: nazev.trim(),
        znacka_id: Number(znackaId),
        kategorie_id: Number(kategorieId),
        koncentrace,
        objem_ml: objemCislo,
        cena: cenaCislo,
        popis: popis.trim() || null,
        pocetni_zasoba: zasobaCislo,
      });
      navigate(`/admin/produkty/${created.parfem_id}`, { replace: true });
    } catch (e) {
      setChyba(e instanceof Error ? e.message : "Vytvoření produktu se nepovedlo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="admin__head">
        <Link to="/admin/produkty" className="detail__back">
          ← Zpět na produkty
        </Link>
        <h1 className="order__title">Nový produkt</h1>
      </div>

      {chyba ? (
        <p className="auth__error" role="alert">
          {chyba}
        </p>
      ) : null}

      <form className="admin-form admin-panel admin-new" onSubmit={odeslat}>
        <label className="field">
          <span>Název</span>
          <input aria-invalid={!!chybyPoli.nazev} value={nazev} onChange={(e) => setNazev(e.target.value)} required minLength={2} maxLength={120} placeholder="např. Vanilkový sen" />
          {chybyPoli.nazev && <small className="field__error" role="alert">{chybyPoli.nazev}</small>}
        </label>
        <div className="admin-form__row">
          <label className="field">
            <span>Značka</span>
            <select value={znackaId} onChange={(e) => setZnackaId(e.target.value)} required>
              <option value="">vyberte značku</option>
              {znacky.map((b) => (
                <option key={b.znacka_id} value={b.znacka_id}>
                  {b.nazev}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Kategorie</span>
            <select value={kategorieId} onChange={(e) => setKategorieId(e.target.value)} required>
              <option value="">vyberte kategorii</option>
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
        <div className="admin-form__row">
          <label className="field">
            <span>Cena (Kč)</span>
            <input aria-invalid={!!chybyPoli.cena} value={cena} onChange={(e) => setCena(e.target.value)} required inputMode="decimal" placeholder="např. 1290" />
            {chybyPoli.cena && <small className="field__error" role="alert">{chybyPoli.cena}</small>}
          </label>
          <label className="field">
            <span>Počáteční zásoba (ks)</span>
            <input aria-invalid={!!chybyPoli.pocetniZasoba} value={pocetniZasoba} onChange={(e) => setPocetniZasoba(e.target.value)} required inputMode="numeric" />
            {chybyPoli.pocetniZasoba && <small className="field__error" role="alert">{chybyPoli.pocetniZasoba}</small>}
          </label>
        </div>
        <label className="field">
          <span>Popis (volitelný)</span>
          <textarea className="field__area" rows={3} value={popis} onChange={(e) => setPopis(e.target.value)} maxLength={4000} />
        </label>
        <p className="admin-form__note">
          Počáteční zásobu najdete v historii skladu jako první příjem.</p>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn--gold btn--sm" disabled={saving}>
            {saving ? "Vytvářím…" : "Vytvořit produkt"}
          </button>
          <Link to="/admin/produkty" className="btn btn--ghost btn--sm">
            Zrušit
          </Link>
        </div>
      </form>
    </>
  );
}
