import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { czk, fetchBrands, fetchCategories, fetchProductDetail, fetchProducts } from "../api";
import { cetnost } from "../cz";
import FilterBar from "../components/FilterBar";
import Pagination from "../components/Pagination";
import ProductCard from "../components/ProductCard";
import ProductImage from "../components/ProductImage";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { URCENI_LABEL, type Brand, type Category, type Filters, type Page, type ProductBrief, type ProductDetail, type SortOption } from "../types";

const PAGE_SIZE = 12;
const HERO_ID = 1; // Dior Sauvage Eau de Parfum – úvodní kampaňová vůně

/** Filtry odvozené z URL – umožňují sdílené odkazy a vyhledávání z hlavičky. */
function parseFilters(params: URLSearchParams): Filters {
  return {
    q: params.get("q") ?? "",
    znackaId: params.get("znacka") ? Number(params.get("znacka")) : null,
    kategorieId: params.get("kategorie") ? Number(params.get("kategorie")) : null,
    cenaMin: params.get("cena_min") ?? "",
    cenaMax: params.get("cena_max") ?? "",
    sort: (params.get("sort") as SortOption) ?? "cena_asc",
  };
}

function filtersToParams(f: Filters, page: number): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.znackaId) p.set("znacka", String(f.znackaId));
  if (f.kategorieId) p.set("kategorie", String(f.kategorieId));
  if (f.cenaMin) p.set("cena_min", f.cenaMin);
  if (f.cenaMax) p.set("cena_max", f.cenaMax);
  if (f.sort !== "cena_asc") p.set("sort", f.sort);
  if (page > 1) p.set("page", String(page));
  return p;
}

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const [reloadTick, setReloadTick] = useState(0);

  const filters = useMemo(() => parseFilters(params), [params]);
  const page = Number(params.get("page") ?? 1) || 1;
  const key = params.toString();

  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [products, setProducts] = useState<Page<ProductBrief> | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);

  // Hero – úvodní kampaň. Preferovaný produkt; při nedostupnosti přepneme na první produkt.
  const [heroId, setHeroId] = useState<number>(HERO_ID);
  const [hero, setHero] = useState<ProductDetail | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchBrands(controller.signal), fetchCategories(controller.signal)])
      .then(([loadedBrands, loadedCategories]) => {
        setBrands(loadedBrands);
        setCategories(loadedCategories);
        setMetaError(null);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setMetaError(error.message);
      });
    return () => controller.abort();
  }, [reloadTick]);

  useEffect(() => {
    const controller = new AbortController();
    setProductsError(null);
    fetchProducts(filters, page, PAGE_SIZE, controller.signal)
      .then(setProducts)
      .catch((error: Error) => {
        if (!controller.signal.aborted) setProductsError(error.message);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadTick]);

  useEffect(() => {
    const controller = new AbortController();
    fetchProductDetail(heroId, controller.signal)
      .then((h) => {
        setHero(h);
        setHeroFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHero(null);
          setHeroFailed(true);
        }
      });
    return () => controller.abort();
  }, [heroId, reloadTick]);

  // Fallback: pokud preferovaný produkt nejde načíst, vezmi první dostupný z katalogu.
  useEffect(() => {
    if (heroFailed && products && products.items.length > 0 && heroId === HERO_ID) {
      setHeroId(products.items[0].parfem_id);
    }
  }, [heroFailed, products, heroId]);

  const patch = useCallback(
    (partial: Partial<Filters>) => {
      setParams(filtersToParams({ ...filters, ...partial }, 1), { replace: true });
    },
    [filters, setParams],
  );

  const reset = useCallback(() => {
    setParams(new URLSearchParams(), { replace: true });
  }, [setParams]);

  const goPage = useCallback(
    (p: number) => {
      setParams(filtersToParams(filters, p), { replace: true });
    },
    [filters, setParams],
  );

  const removeFilter = useCallback(
    (patch_ : Partial<Filters>) => {
      setParams(filtersToParams({ ...filters, ...patch_ }, 1), { replace: true });
    },
    [filters, setParams],
  );

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (filters.q) activeChips.push({ key: "q", label: `Hledané: ${filters.q}`, onRemove: () => removeFilter({ q: "" }) });
  if (filters.znackaId) {
    const b = brands?.find((x) => x.znacka_id === filters.znackaId);
    activeChips.push({ key: "z", label: `Značka: ${b?.nazev ?? "vybráno"}`, onRemove: () => removeFilter({ znackaId: null }) });
  }
  if (filters.kategorieId) {
    const c = categories?.find((x) => x.kategorie_id === filters.kategorieId);
    activeChips.push({ key: "k", label: `Kategorie: ${c?.nazev ?? "vybráno"}`, onRemove: () => removeFilter({ kategorieId: null }) });
  }
  if (filters.cenaMin || filters.cenaMax) {
    const range = `Cena: ${filters.cenaMin || "0"}–${filters.cenaMax || "∞"} Kč`;
    activeChips.push({ key: "c", label: range, onRemove: () => removeFilter({ cenaMin: "", cenaMax: "" }) });
  }
  const hasActive = activeChips.length > 0;

  const showHero = hero && page === 1 && !hasActive;

  return (
    <>
      {showHero && hero ? (
        <section className="hero" aria-label="Úvodní kampaň">
          <div className="hero__inner">
            <div className="hero__copy">
              <span className="hero__eyebrow">{hero.znacka_nazev}{hero.parfem_id === HERO_ID && ` · ${hero.nazev}`}</span>
              <h1 className="hero__title">
                {hero.parfem_id === HERO_ID ? "Síla soumraku" : hero.nazev}
              </h1>
              <p className="hero__desc">
                {hero.popis ??
                  `Vůně ${hero.znacka_nazev} ${hero.nazev} – ${hero.koncentrace}, ${hero.objem_ml} ml.`}
              </p>
              <div className="hero__facts">
                <span className="badge badge--conc">{hero.koncentrace}</span>
                <span className="badge badge--conc">{hero.objem_ml} ml</span>
                <span className="badge badge--conc">
                  {hero.kategorie_nazev} · {URCENI_LABEL[hero.urceni]}
                </span>
                <span className={`badge ${hero.skladem > 0 ? "badge--stock" : "badge--none"}`}>
                  {hero.skladem > 0
                    ? `skladem ${cetnost(hero.skladem, "kus", "kusy", "kusů")}`
                    : "vyprodáno"}
                </span>
              </div>
              <div className="hero__actions">
                <Link to={`/produkt/${hero.parfem_id}`} className="btn btn--gold">
                  Objevit vůni
                </Link>
                <span className="hero__price">{czk.format(hero.cena)}</span>
              </div>
            </div>
            <div className="hero__media">
              <div className="hero__stage">
                <ProductImage productId={hero.parfem_id} brand={hero.znacka_nazev} name={hero.nazev} eager />
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div className="page-head">
        <div>
          <h1>Katalog parfémů</h1>
          <p>Aktuální nabídka vůní – přehledně na jednom místě.</p>
        </div>
        {products ? <span className="result-count">{cetnost(products.total, "parfém", "parfémy", "parfémů")} ve výběru</span> : null}
      </div>

      {metaError ? (
        <ErrorBox error={`Načtení značek a kategorií se nepovedlo: ${metaError}`} onRetry={() => setReloadTick((tick) => tick + 1)} />
      ) : (
        <>
          {brands && categories ? (
            <>
              <FilterBar brands={brands} categories={categories} filters={filters} onPatch={patch} onReset={reset} />
              <div className="filters__active">
                {activeChips.map((chip) => (
                  <span className="chip-active" key={chip.key}>
                    {chip.label}
                    <button type="button" onClick={chip.onRemove} aria-label={`Odebrat filtr: ${chip.label}`}>
                      ×
                    </button>
                  </span>
                ))}
                {hasActive ? (
                  <button type="button" className="filters__clearall" onClick={reset}>
                    zrušit vše
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <LoadingBox text="Načítám značky a kategorie…" />
          )}

          {productsError ? (
            <ErrorBox error={productsError} onRetry={() => setReloadTick((tick) => tick + 1)} />
          ) : !products ? (
            <div className="grid" aria-hidden="true">
              {Array.from({ length: PAGE_SIZE }).map((_, i) => (
                <div className="skeleton-card" key={i}>
                  <div className="sk sk-media" />
                  <div className="sk sk-line" />
                  <div className="sk sk-line-sm" />
                  <div className="sk sk-line-sm" />
                </div>
              ))}
            </div>
          ) : products.items.length === 0 ? (
            <EmptyBox
              title="Žádný parfém neodpovídá filtrům"
              hint="Zkuste změnit hledaný výraz nebo zrušit filtry."
            />
          ) : (
            <>
              <div className="grid">
                {products.items.map((product) => (
                  <ProductCard key={product.parfem_id} product={product} />
                ))}
              </div>
              <Pagination
                page={products.page}
                pages={products.pages}
                total={products.total}
                pageSize={products.page_size}
                onChange={goPage}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
