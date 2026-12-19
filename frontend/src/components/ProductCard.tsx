import { Link } from "react-router-dom";
import { czk } from "../api";
import type { ProductBrief } from "../types";
import FlaconPlaceholder from "./FlaconPlaceholder";

export default function ProductCard({ product }: { product: ProductBrief }) {
  const hodnoceni =
    product.hodnoceni === null ? null : product.hodnoceni.toFixed(2).replace(".", ",");
  return (
    <Link to={`/produkt/${product.parfem_id}`} className="card">
      <div className="card__flacon">
        <FlaconPlaceholder productId={product.parfem_id} brand={product.znacka_nazev} />
      </div>
      <span className="card__brand">{product.znacka_nazev}</span>
      <h3 className="card__name">{product.nazev}</h3>
      <span className="card__meta">
        {product.kategorie_nazev} · {product.urceni} · {product.objem_ml} ml
      </span>
      <div className="card__row">
        <span className="card__price">{czk.format(product.cena)}</span>
        <span className="badge badge--conc">{product.koncentrace}</span>
      </div>
      <div className="card__row">
        <span className="card__meta">
          {hodnoceni ? `★ ${hodnoceni}` : "zatím nehodnoceno"}
        </span>
        <span className={`badge ${product.skladem > 0 ? "badge--stock" : "badge--none"}`}>
          {product.skladem > 0 ? `skladem ${product.skladem} ks` : "vyprodáno"}
        </span>
      </div>
    </Link>
  );
}
