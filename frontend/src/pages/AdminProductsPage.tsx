import ProductImage from "../components/ProductImage";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { czk, fetchAdminProducts, fetchBrands, fetchCategories } from "../api";
import { useAuth } from "../auth";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  ADMIN_SORT_PRODUKTU_LABEL,
  STAV_ZASOBY_LABEL,
  type AdminProdukt,
  type AdminSortProduktu,
  type Brand,
  type Category,
  type StavZasoby,
} from "../types";

const SORTY = Object.keys(ADMIN_SORT_PRODUKTU_LABEL) as AdminSortProduktu[];
const ZASOBY = Object.keys(STAV_ZASOBY_LABEL) as StavZasoby[];
const PAGE_SIZE = 20;

export default function AdminProductsPage() {
  const { isAdmin, status } = useAuth();
  const [draftQ, setDraftQ] = useState("");
  const [q, setQ] = useState("");
  const [znackaId, setZnackaId] = useState<string>("");
  const [kategorieId, setKategorieId] = useState<string>("");
  const [search, setSearch] = useSearchParams();
  const filter = search.get("zasoba");
  const zasoba = filter === "nizka" || filter === "vyprodane" || filter === "skladem" ? filter : "";
  const setZasoba = (stav: StavZasoby | "") => setSearch(stav ? { zasoba: stav } : {}, { replace: true });
  const [sort, setSort] = useState<AdminSortProduktu>("id_desc");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [znacky, setZnacky] = useState<Brand[]>([]);
  const [kategorie, setKategorie] = useState<Category[]>([]);
  const [data, setData] = useState<{ items: AdminProdukt[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nacteni = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const res = await fetchAdminProducts({
        q: q.trim() || undefined,
        znacka_id: znackaId === "" ? undefined : Number(znackaId),
        kategorie_id: kategorieId === "" ? undefined : Number(kategorieId),
        zasoba: zasoba === "" ? undefined : zasoba,
        sort,
        page,
        page_size: PAGE_SIZE,
      }, signal);
      if (signal.aborted) return;
      setData({ items: res.items, total: res.total, pages: res.pages });
    } catch (e) {
      if (signal.aborted) return;
      setData(null);
      setError(e instanceof Error ? e.message : "Načtení produktů se nepovedlo.");
    }
  }, [q, znackaId, kategorieId, zasoba, sort, page]);

  useEffect(() => {
    if (status !== "authed" || !isAdmin) return;
    const controller = new AbortController();
    void nacteni(controller.signal);
    return () => controller.abort();
  }, [status, isAdmin, nacteni, reload]);

  useEffect(() => {
    if (status !== "authed" || !isAdmin) return;
    const controller = new AbortController();
    Promise.all([fetchBrands(controller.signal), fetchCategories(controller.signal)])
      .then(([b, k]) => {
        setZnacky(b);
        setKategorie(k);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [status, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Správa produktů</h1>
        <p>Stránka je dostupná pouze administrátorům.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  const vyhledat = (e: FormEvent) => {
    e.preventDefault();
    setQ(draftQ);
    setPage(1);
  };

  const zasobaBadge = (produkt: AdminProdukt) => {
    if (produkt.vyprodano) return <span className="badge badge--none">Vyprodáno</span>;
    if (produkt.nizka_zasoba) return <span className="badge badge--low">Nízká zásoba</span>;
    return <span className="badge badge--stock">Skladem</span>;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Produkty</h1>
          <p>
            {data
              ? `${cetnost(data.total, "produkt", "produkty", "produktů")} ve výběru · strana ${page} / ${data.pages}`
              : "…"}
          </p>
        </div>
        <Link to="/admin/produkty/novy" className="btn btn--gold btn--sm">
          + Nový produkt
        </Link>
      </div>

      <form className="admin-bar" onSubmit={vyhledat} aria-label="Filtr produktů">
        <div className="admin-filter">
          <label className="field">
            <span>Hledat název</span>
            <input
              type="search"
              value={draftQ}
              maxLength={120}
              placeholder="např. Vanila"
              onChange={(e) => {
                setDraftQ(e.target.value);
              }}
            />
          </label>
          <label className="field">
            <span>Značka</span>
            <select value={znackaId} onChange={(e) => { setZnackaId(e.target.value); setPage(1); }}>
              <option value="">vše</option>
              {znacky.map((b) => (
                <option key={b.znacka_id} value={b.znacka_id}>
                  {b.nazev}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Kategorie</span>
            <select value={kategorieId} onChange={(e) => { setKategorieId(e.target.value); setPage(1); }}>
              <option value="">vše</option>
              {kategorie.map((k) => (
                <option key={k.kategorie_id} value={k.kategorie_id}>
                  {k.nazev}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Řadit</span>
            <select value={sort} onChange={(e) => { setSort(e.target.value as AdminSortProduktu); setPage(1); }}>
              {SORTY.map((s) => (
                <option key={s} value={s}>
                  {ADMIN_SORT_PRODUKTU_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn--gold btn--sm">
            Filtrat
          </button>
        </div>
        <div className="admin-filter" role="group" aria-label="Filtr zásoby">
          <button
            type="button"
            aria-pressed={zasoba === ""}
            className={`chip ${zasoba === "" ? "is-active" : ""}`}
            onClick={() => { setZasoba(""); setPage(1); }}
          >
            vše
          </button>
          {ZASOBY.map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={zasoba === z}
              className={`chip ${zasoba === z ? "is-active" : ""}`}
              onClick={() => { setZasoba(z); setPage(1); }}
            >
              {STAV_ZASOBY_LABEL[z]}
            </button>
          ))}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReload((r) => r + 1)}>
            Obnovit
          </button>
        </div>
      </form>

      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám produkty…" /> : null}

      {data ? (
        data.items.length === 0 ? (
          <div className="gate">
            <h2>Žádný produkt neodpovídá výběru</h2>
            <p>Zkuste jiný název, značku, kategorii nebo zásobu.</p>
          </div>
        ) : (
          <table className="admin-list admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Produkt</th>
                <th>Koncentrace</th>
                <th className="num">Objem</th>
                <th className="num">Cena</th>
                <th className="num">Skladem</th>
                <th>Stav zásoby</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.parfem_id}>
                  <td data-label="Číslo">#{p.parfem_id}</td>
                  <td data-label="Produkt">
                    <span className="admin-thumb"><ProductImage productId={p.parfem_id} brand={p.znacka_nazev} name={p.nazev} /></span>
                    <strong>
                      <Link to={`/admin/produkty/${p.parfem_id}`}>
                        {p.znacka_nazev} {p.nazev}
                      </Link>
                    </strong>
                    <br />
                    <span className="muted">{p.kategorie_nazev}</span>
                  </td>
                  <td data-label="Koncentrace">{p.koncentrace}</td>
                  <td data-label="Objem" className="num">{p.objem_ml} ml</td>
                  <td data-label="Cena" className="num">{czk.format(p.cena)}</td>
                  <td data-label="Skladem" className="num">{p.skladem}</td>
                  <td data-label="Stav zásoby">{zasobaBadge(p)}</td>
                  <td data-label="Akce">
                    <Link to={`/admin/produkty/${p.parfem_id}`} className="btn btn--ghost btn--sm">
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : null}

      {data && data.pages > 1 ? (
        <nav className="pagination" aria-label="Stránkování">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            ← předchozí
          </button>
          <span>
            strana {page} / {data.pages}
          </span>
          <button type="button" onClick={() => setPage((p) => Math.min(data.pages, p + 1))} disabled={page >= data.pages}>
            další →
          </button>
        </nav>
      ) : null}
    </>
  );
}
