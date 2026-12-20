import { useCallback, useEffect, useState } from "react";
import { fetchBrands, fetchCategories, fetchProducts } from "../api";
import { cetnost } from "../cz";
import FilterBar from "../components/FilterBar";
import Pagination from "../components/Pagination";
import ProductCard from "../components/ProductCard";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import type { Brand, Category, Filters, Page, ProductBrief } from "../types";

const PAGE_SIZE = 12;

const EMPTY_FILTERS: Filters = {
  q: "",
  znackaId: null,
  kategorieId: null,
  cenaMin: "",
  cenaMax: "",
  sort: "cena_asc",
};

export default function CatalogPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0); // zvýšení vynutí novamente nacteni

  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [products, setProducts] = useState<Page<ProductBrief> | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);

  // Slovníky (značky + kategorie) – jedna kombinace na reload.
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

  // Produkty – reagují na každou změnu filtru / strany / reloadu.
  useEffect(() => {
    const controller = new AbortController();
    setProductsError(null);
    fetchProducts(filters, page, PAGE_SIZE, controller.signal)
      .then(setProducts)
      .catch((error: Error) => {
        // Zrušení starším požadavkem není chyba – starou odpověď prostě zahodíme.
        if (!controller.signal.aborted) setProductsError(error.message);
      });
    return () => controller.abort();
  }, [filters, page, reloadTick]);

  const patch = useCallback((partial: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...partial }));
    setPage(1); // jakákoliv změna filtrů začíná znovu na první straně
  }, []);

  const reset = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Katalog parfémů</h1>
          <p>Vůně se zobrazují z aktuální nabídky – žádné naslepo nasazené vzorky.</p>
        </div>
        {products ? <span className="result-count">{cetnost(products.total, "parfém", "parfémy", "parfémů")} ve výběru</span> : null}
      </div>

      {metaError ? (
        <ErrorBox
          error={`Slovníky se nepodařilo načíst: ${metaError}`}
          onRetry={() => setReloadTick((tick) => tick + 1)}
        />
      ) : (
        <>
          {brands && categories ? (
            <FilterBar
              brands={brands}
              categories={categories}
              filters={filters}
              onPatch={patch}
              onReset={reset}
            />
          ) : (
            <LoadingBox text="Načítám značky a kategorie…" />
          )}

          {productsError ? (
            <ErrorBox error={productsError} onRetry={() => setReloadTick((tick) => tick + 1)} />
          ) : !products ? (
            <LoadingBox text="Načítám produkty…" />
          ) : products.items.length === 0 ? (
            <EmptyBox
              title="Žádný parfém neodpovídá filtrům"
              hint="Zkuste změnit hledaný výraz nebo kliknout na „zrušit filtry“."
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
                onChange={setPage}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
