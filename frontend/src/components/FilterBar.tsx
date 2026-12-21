import { useEffect, useState } from "react";
import type { Brand, Category, Filters, SortOption } from "../types";
import { URCENI_LABEL } from "../types";

const SORTS: { value: SortOption; label: string }[] = [
  { value: "cena_asc", label: "Od nejlevnějších" },
  { value: "cena_desc", label: "Od nejdražších" },
  { value: "hodnoceni_desc", label: "Podle hodnocení" },
  { value: "hodnoceni_asc", label: "Nejhůře hodnocené" },
  { value: "nazev_asc", label: "Podle názvu A–Z" },
];

/** Umožňuje pouze nezáporná čísla s tečkou nebo čárkou (odesílá se tečka). */
function parsePrice(raw: string): string | null {
  const normalized = raw.replace(",", ".");
  if (normalized === "") return "";
  return /^\d{1,7}(\.\d{1,2})?$/.test(normalized) ? normalized : null;
}

interface Props {
  brands: Brand[];
  categories: Category[];
  filters: Filters;
  onPatch: (patch: Partial<Filters>) => void;
  onReset: () => void;
}

export default function FilterBar({ brands, categories, filters, onPatch, onReset }: Props) {
  const [searchText, setSearchText] = useState(filters.q);
  // na mobilu je pole filtrů sbalené – rozbalí se tlačítkem „Filtry“
  const [open, setOpen] = useState(false);

  // Změna filtru zvenčí (např. reset) ⇒ text inputu musí sedět na stav filtrů.
  useEffect(() => setSearchText(filters.q), [filters.q]);

  // Debounce hledání – zbytečně nezatěžujeme API při psaní.
  useEffect(() => {
    if (searchText === filters.q) return;
    const timer = window.setTimeout(() => onPatch({ q: searchText }), 400);
    return () => window.clearTimeout(timer);
  }, [searchText, filters.q, onPatch]);

  const pocetAktivnich = [
    filters.q,
    filters.znackaId !== null,
    filters.kategorieId !== null,
    filters.cenaMin,
    filters.cenaMax,
  ].filter(Boolean).length;

  return (
    <div className="filters">
      <button
        type="button"
        className="filters__toggle"
        aria-expanded={open}
        aria-controls="filterove-pole"
        onClick={() => setOpen((o) => !o)}
      >
        Filtry{pocetAktivnich > 0 ? ` (${pocetAktivnich})` : ""}
      </button>
      <div className={`filters__panel${open ? " is-open" : ""}`} id="filterove-pole">
        <div className="filters__clip">
          <div className="filters__pole">
            <div>
              <label htmlFor="f-q">Hledat vůni</label>
              <input
                id="f-q"
                type="search"
                placeholder="např. Sauvage"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="f-znacka">značka</label>
              <select
                id="f-znacka"
                value={filters.znackaId ?? ""}
                onChange={(e) =>
                  onPatch({ znackaId: e.target.value ? Number(e.target.value) : null })
                }
              >
                <option value="">Všechny</option>
                {brands.map((brand) => (
                  <option key={brand.znacka_id} value={brand.znacka_id}>
                    {brand.nazev}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="f-kategorie">kategorie</label>
              <select
                id="f-kategorie"
                value={filters.kategorieId ?? ""}
                onChange={(e) =>
                  onPatch({ kategorieId: e.target.value ? Number(e.target.value) : null })
                }
              >
                <option value="">Všechny</option>
                {categories.map((cat) => (
                  <option key={cat.kategorie_id} value={cat.kategorie_id}>
                    {cat.nazev} ({URCENI_LABEL[cat.urceni]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="f-min">cena od (Kč)</label>
              <input
                id="f-min"
                type="text"
                inputMode="numeric"
                placeholder="např. 1000"
                value={filters.cenaMin}
                onChange={(e) => {
                  const parsed = parsePrice(e.target.value);
                  if (parsed !== null) onPatch({ cenaMin: parsed });
                }}
              />
            </div>
            <div>
              <label htmlFor="f-max">cena do (Kč)</label>
              <input
                id="f-max"
                type="text"
                inputMode="numeric"
                placeholder="např. 5000"
                value={filters.cenaMax}
                onChange={(e) => {
                  const parsed = parsePrice(e.target.value);
                  if (parsed !== null) onPatch({ cenaMax: parsed });
                }}
              />
            </div>
            <div>
              <label htmlFor="f-sort">řadit podle</label>
              <select
                id="f-sort"
                value={filters.sort}
                onChange={(e) => onPatch({ sort: e.target.value as SortOption })}
              >
                {SORTS.map((sort) => (
                  <option key={sort.value} value={sort.value}>
                    {sort.label}
                  </option>
                ))}
              </select>
            </div>
            <button className="filters__reset" type="button" onClick={onReset}>
              Zrušit filtry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
