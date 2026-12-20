import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { cetnost } from "../cz";
import ApiStatusBadge from "./ApiStatusBadge";

export default function Header() {
  const { status, user, isAdmin, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();

  const prihlaseny = status === "authed" && user !== null;

  function odhlasit() {
    logout();
    navigate("/");
  }

  return (
    <header className="header">
      <div className="header__inner">
        <Link to="/" className="header__brand" aria-label="Domů na katalog">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect x="28" y="8" width="8" height="7" rx="2" fill="#c8a15a" />
            <rect x="26" y="15" width="12" height="5" rx="2" fill="#e8d9b8" />
            <rect x="22" y="20" width="20" height="34" rx="7" fill="#221e26" stroke="#c8a15a" strokeWidth="2" />
            <path d="M26 44 Q32 30 38 44" fill="none" stroke="#c8a15a" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="header__title">
            E-shop s parfémy
            <small>školní demonstrační projekt</small>
          </span>
        </Link>

        <nav className="header__nav" aria-label="Hlavní navigace">
          <NavLink to="/" end className="header__link">
            Katalog
          </NavLink>
          <NavLink to="/kosik" className="header__link header__link--cart">
            Košík
            {cart.pocet_polozek > 0 ? (
              <span className="cart-badge" aria-label={`${cetnost(cart.pocet_polozek, "kus", "kusy", "kusů")} v košíku`}>
                {cart.pocet_polozek}
              </span>
            ) : null}
          </NavLink>
          {prihlaseny ? (
            <NavLink to="/objednavky" className="header__link">
              Moje objednávky
            </NavLink>
          ) : null}
          {isAdmin ? (
            <NavLink to="/admin" className="header__link header__link--admin">
              Administrace
            </NavLink>
          ) : null}
        </nav>

        <div className="header__auth">
          <ApiStatusBadge />
          {prihlaseny ? (
            <div className="header__user">
              <span className="header__username" title={user.email}>
                {user.jmeno} {user.prijmeni}
              </span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={odhlasit}>
                Odhlásit
              </button>
            </div>
          ) : (
            <div className="header__guest">
              <Link to="/prihlaseni" className="btn btn--ghost btn--sm">
                Přihlásit
              </Link>
              <Link to="/registrace" className="btn btn--gold btn--sm">
                Registrace
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
