import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchBrands } from "../api";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import type { Brand } from "../types";

export default function BrandsPage() {
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    fetchBrands(controller.signal)
      .then(setBrands)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [reload]);

  if (error) return <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Značky</h1>
          <p>Přehled domů, jejichž vůně v nabídce máme. Klikněte na značku a projdete její parfémy.</p>
        </div>
      </div>

      {!brands ? (
        <LoadingBox text="Načítám značky…" />
      ) : (
        <div className="brands">
          {brands.map((b) => (
            <Link key={b.znacka_id} to={`/?znacka=${b.znacka_id}`} className="brand-card">
              <span className="brand-card__mark" aria-hidden="true">
                {b.nazev.slice(0, 1).toUpperCase()}
              </span>
              <span className="brand-card__name">{b.nazev}</span>
              <span className="brand-card__meta">
                {b.zeme_puvodu ?? "—"}
                {b.rok_zalozeni ? ` · od ${b.rok_zalozeni}` : ""}
              </span>
              <span className="brand-card__count">
                {cetnost(b.pocet_parfmu, "parfém", "parfémy", "parfémů")}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
