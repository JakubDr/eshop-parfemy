import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { czk, fetchProductDetail } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import FlaconPlaceholder from "../components/FlaconPlaceholder";
import { ErrorBox, LoadingBox } from "../components/Status";
import type { ProductDetail } from "../types";

function formatHodnoceni(value: number | null): string {
  return value === null ? "zatím nehodnoceno" : `★ ${value.toFixed(2).replace(".", ",")}`;
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [qty, setQty] = useState(1);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const { addItem, busy } = useCart();
  const { status } = useAuth();
  const navigate = useNavigate();

  const pridat = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (status !== "authed") {
      navigate("/prihlaseni", { state: { z: `/produkt/${id}` } });
      return;
    }
    try {
      await addItem(Number(id), qty);
      setFlash({ ok: true, text: `Přidáno ${qty}× do košíku` });
    } catch (err) {
      setFlash({ ok: false, text: err instanceof Error ? err.message : "Přidání se nezdařilo." });
    }
    window.setTimeout(() => setFlash(null), 2400);
  };

  useEffect(() => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      setError("Neplatná adresa produktu — ID musí být kladné celé číslo.");
      return;
    }
    const controller = new AbortController();
    setProduct(null);
    setError(null);
    setQty(1);
    fetchProductDetail(numericId, controller.signal)
      .then(setProduct)
      .catch((caught: Error) => {
        if (!controller.signal.aborted) setError(caught.message);
      });
    return () => controller.abort();
  }, [id, reloadTick]);

  if (error) {
    return (
      <>
        <ErrorBox error={error} onRetry={() => setReloadTick((tick) => tick + 1)} />
        <p>
          <Link to="/">← Zpět na katalog</Link>
        </p>
      </>
    );
  }

  if (!product) {
    return <LoadingBox text="Načítám detail produktu…" />;
  }

  return (
    <div className="detail">
      <div className="detail__flacon">
        <FlaconPlaceholder productId={product.parfem_id} brand={product.znacka_nazev} />
      </div>
      <div>
        <Link className="detail__back" to="/">
          ← zpět na katalog
        </Link>
        <p className="detail__brand">
          {product.znacka.nazev}
          {product.znacka.zeme_puvodu ? ` · ${product.znacka.zeme_puvodu}` : ""}
        </p>
        <h1 className="detail__name">{product.nazev}</h1>
        <div className="detail__facts">
          <span className="badge badge--conc">{product.koncentrace}</span>
          <span className="badge badge--conc">{product.objem_ml} ml</span>
          <span className="badge badge--conc">
            {product.kategorie.nazev} · {product.urceni}
          </span>
          <span className="badge badge--conc">{formatHodnoceni(product.hodnoceni)}</span>
          <span className={`badge ${product.skladem > 0 ? "badge--stock" : "badge--none"}`}>
            {product.skladem > 0 ? `skladem ${product.skladem} ks` : "vyprodáno"}
          </span>
        </div>
        <p className="detail__price">{czk.format(product.cena)}</p>
        {product.skladem > 0 ? (
          <div className="detail__buy">
            <div className="qty" role="group" aria-label="Množství">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                disabled={qty <= 1}
                aria-label="Snížit množství"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={product.skladem}
                value={qty}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setQty(Number.isFinite(n) ? Math.min(product.skladem, Math.max(1, Math.trunc(n))) : 1);
                }}
                aria-label="Počet kusů"
              />
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(product.skladem, q + 1))}
                disabled={qty >= product.skladem}
                aria-label="Zvýšit množství"
              >
                +
              </button>
            </div>
            <button type="button" className="btn btn--gold" onClick={pridat} disabled={busy}>
              Přidat do košíku · {czk.format(product.cena * qty)}
            </button>
            <Link to="/kosik" className="btn btn--ghost">
              Jít do košíku
            </Link>
            {flash ? (
              <p className={`detail__flash ${flash.ok ? "detail__flash--ok" : "detail__flash--err"}`}>
                {flash.text}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="detail__buy detail__buy--none">
            Tento produkt je momentálně vyprodán.
          </p>
        )}
        {product.popis ? (
          <p className="detail__desc">{product.popis}</p>
        ) : (
          <p className="detail__desc">Popis výrobce zatím nebyl v databázi zadán.</p>
        )}
        <table className="detail__table">
          <tbody>
            <tr>
              <th scope="row">Značka</th>
              <td>
                {product.znacka.nazev}
                {product.znacka.web ? (
                  <>
                    {" – "}
                    <a href={product.znacka.web} target="_blank" rel="noreferrer">
                      web značky
                    </a>
                  </>
                ) : null}
              </td>
            </tr>
            <tr>
              <th scope="row">Země původu</th>
              <td>{product.znacka.zeme_puvodu ?? "neuvedena"}</td>
            </tr>
            <tr>
              <th scope="row">Založení značky</th>
              <td>{product.znacka.rok_zalozeni ?? "neuveden"}</td>
            </tr>
            <tr>
              <th scope="row">Kategorie</th>
              <td>{product.kategorie.nazev}</td>
            </tr>
            <tr>
              <th scope="row">Učení</th>
              <td>{product.urceni}</td>
            </tr>
            <tr>
              <th scope="row">Kategorie aktivní</th>
              <td>{product.kategorie.aktivni ? "ano" : "ne"}</td>
            </tr>
          </tbody>
        </table>
        <p className="detail__desc" style={{ marginTop: "1.4rem" }}>
          * Obrázek je důstojná ilustrační náhrada — databáze zatím neobsahuje
          tabulku s produktovými fotografiemi.
        </p>
      </div>
    </div>
  );
}
