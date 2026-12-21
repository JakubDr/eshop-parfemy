import { Link, useNavigate } from "react-router-dom";
import { czk } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { cetnost } from "../cz";
import { LoadingBox } from "../components/Status";
import ProductImage from "../components/ProductImage";

export default function CartPage() {
  const { status } = useAuth();
  const { cart, loading, busy, error, setQty, removeItem } = useCart();
  const navigate = useNavigate();

  if (status !== "authed") {
    return (
      <div className="gate">
        <h1>Košík</h1>
        <p>Pro uložení zboží do košíku se prosím přihlaste nebo zaregistrujte.</p>
        <div className="gate__actions">
          <Link to="/prihlaseni" state={{ z: "/kosik" }} className="btn btn--gold">
            Přihlásit se
          </Link>
          <Link to="/registrace" state={{ z: "/kosik" }} className="btn btn--ghost">
            Vytvořit účet
          </Link>
        </div>
      </div>
    );
  }

  if (loading && cart.polozky.length === 0) return <LoadingBox text="Načítám košík…" />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Košík</h1>
          <p>Zboží v košíku je uloženo k vašemu účtu – zůstane v něm i po odhlášení.</p>
        </div>
      </div>

      {error ? (
        <p className="auth__error" role="alert">
          {error}
        </p>
      ) : null}

      {cart.polozky.length === 0 ? (
        <div className="gate">
          <h2>Košík je prázdný</h2>
          <p>Přidejte vůni z katalogu a objeví se tady.</p>
          <Link to="/" className="btn btn--gold">
            Zpět do katalogu
          </Link>
        </div>
      ) : (
        <div className="cart">
          <div className="cart__list">
            {cart.polozky.map((item) => (
              <div className="cart__item" key={item.polozka_id}>
                <div className="cart__itemrow">
                  <div className="cart__thumb" aria-hidden="true">
                    <ProductImage productId={item.parfem_id} brand={item.znacka_nazev} name={item.nazev} />
                  </div>
                  <div className="cart__info">
                    <Link to={`/produkt/${item.parfem_id}`} className="cart__name">
                      {item.nazev}
                    </Link>
                    <span className="cart__brand">
                      {item.znacka_nazev} · {item.koncentrace} · {item.objem_ml} ml
                    </span>
                    <span className="cart__unit">
                      jednotková cena {czk.format(item.cena)} · skladem{" "}
                      {cetnost(item.skladem, "kus", "kusy", "kusů")}
                    </span>
                  </div>
                </div>
                <div className="cart__controls">
                  <div className="qty" role="group" aria-label="Množství">
                    <button
                      type="button"
                      onClick={() => setQty(item.parfem_id, item.pocet - 1).catch(() => undefined)}
                      disabled={busy || item.pocet <= 1}
                      aria-label="Snížit"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={item.skladem}
                      value={item.pocet}
                      disabled={busy}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n)) {
                          setQty(item.parfem_id, Math.min(item.skladem, Math.max(1, Math.trunc(n)))).catch(() => undefined);
                        }
                      }}
                      aria-label="Počet kusů"
                    />
                    <button
                      type="button"
                      onClick={() => setQty(item.parfem_id, item.pocet + 1).catch(() => undefined)}
                      disabled={busy || item.pocet >= item.skladem}
                      aria-label="Zvýšit"
                    >
                      +
                    </button>
                  </div>
                  <span className="cart__line">{czk.format(item.soucet)}</span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => removeItem(item.parfem_id).catch(() => undefined)}
                    disabled={busy}
                  >
                    Odebrat
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="cart__summary">
            <h3>Rekapitulace</h3>
            <dl className="totals">
              <div>
                <dt>Zboží ({cetnost(cart.pocet_polozek, "kus", "kusy", "kusů")})</dt>
                <dd>{czk.format(cart.celkem_cena)}</dd>
              </div>
              <div>
                <dt>Doprava</dt>
                <dd className="muted">zvolíte při dokončení nákupu</dd>
              </div>
            </dl>
            <p className="cart__grand">
              <span>Zboží celkem</span>
              <strong>{czk.format(cart.celkem_cena)}</strong>
            </p>
            <button type="button" className="btn btn--gold btn--block" onClick={() => navigate("/checkout")}>
              Dokončit nákup
            </button>
            <Link to="/" className="btn btn--ghost btn--block">
              Pokračovat v nákupu
            </Link>
          </aside>
        </div>
      )}
    </>
  );
}
