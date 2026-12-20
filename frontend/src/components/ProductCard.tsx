import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { czk } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { cetnost } from "../cz";
import { URCENI_LABEL, type ProductBrief } from "../types";
import FlaconPlaceholder from "./FlaconPlaceholder";

export default function ProductCard({ product }: { product: ProductBrief }) {
  const hodnoceni =
    product.hodnoceni === null ? null : product.hodnoceni.toFixed(2).replace(".", ",");
  const { addItem, busy } = useCart();
  const { status } = useAuth();
  const navigate = useNavigate();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pridat = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (status !== "authed") {
      navigate("/prihlaseni", { state: { z: `/produkt/${product.parfem_id}` } });
      return;
    }
    try {
      await addItem(product.parfem_id, 1);
      setMsg({ ok: true, text: "Přidáno do košíku" });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Přidání se nezdařilo." });
    }
    window.setTimeout(() => setMsg(null), 2200);
  };

  return (
    <div className="card">
      <Link to={`/produkt/${product.parfem_id}`} className="card__link" aria-label={product.nazev} />
      <div className="card__flacon">
        <FlaconPlaceholder productId={product.parfem_id} brand={product.znacka_nazev} />
      </div>
      <span className="card__brand">{product.znacka_nazev}</span>
      <h3 className="card__name">{product.nazev}</h3>
      <span className="card__meta">
        {product.kategorie_nazev} · {URCENI_LABEL[product.urceni]} · {product.objem_ml} ml
      </span>
      <div className="card__row">
        <span className="card__meta">
          {hodnoceni ? `★ ${hodnoceni}` : "zatím nehodnoceno"}
        </span>
        <span className={`badge ${product.skladem > 0 ? "badge--stock" : "badge--none"}`}>
          {product.skladem > 0 ? `skladem ${cetnost(product.skladem, "kus", "kusy", "kusů")}` : "vyprodáno"}
        </span>
      </div>
      <div className="card__row">
        <span className="card__price">{czk.format(product.cena)}</span>
        <button
          type="button"
          className="btn btn--gold btn--sm"
          onClick={pridat}
          disabled={product.skladem === 0 || busy}
          title={product.skladem === 0 ? "Vyprodáno" : "Přidat 1 kus do košíku"}
        >
          {product.skladem === 0 ? "Vyprodáno" : "Do košíku"}
        </button>
      </div>
      {msg ? (
        <p className={`card__flash ${msg.ok ? "card__flash--ok" : "card__flash--err"}`}>{msg.text}</p>
      ) : null}
    </div>
  );
}
