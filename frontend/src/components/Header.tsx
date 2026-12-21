import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { cetnost } from "../cz";
import Logo from "./Logo";

export default function Header() {
  const { status, user, isAdmin, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [open]);
  const [term, setTerm] = useState("");

  const prihlaseny = status === "authed" && user !== null;

  function odhlasit() {
    logout();
    setOpen(false);
    navigate("/");
  }

  function hledat(e: FormEvent) {
    e.preventDefault();
    const q = term.trim();
    setOpen(false);
    navigate(q ? `/?q=${encodeURIComponent(q)}` : "/");
  }

  const close = () => setOpen(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `header__link${isActive ? " is-active" : ""}`;

  return (
    <header className="header"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          close();
          toggle.current?.focus();
        }
      }}
    >
      <div className="header__inner">
        <Link to="/" className="header__brand" aria-label="VELORA – domů na katalog" onClick={close}>
          <Logo />
        </Link>

        <nav ref={menu} id="hlavni-navigace" className={`header__nav${open ? " is-open" : ""}`} aria-label="Hlavní navigace">
          <NavLink to="/" end className={linkClass} onClick={close}>
            Katalog
          </NavLink>
          <NavLink to="/znacky" className={linkClass} onClick={close}>
            Značky
          </NavLink>
          <NavLink to="/projekt" className={linkClass} onClick={close}>
            O projektu
          </NavLink>
          <NavLink to="/kosik" className={`header__link header__link--cart${open ? " is-active" : ""}`} onClick={close}>
            Košík
            {cart.pocet_polozek > 0 ? (
              <span className="cart-badge" aria-label={`${cetnost(cart.pocet_polozek, "kus", "kusy", "kusů")} v košíku`}>
                {cart.pocet_polozek}
              </span>
            ) : null}
          </NavLink>
          {prihlaseny ? (
            <NavLink to="/objednavky" className={linkClass} onClick={close}>
              Moje objednávky
            </NavLink>
          ) : null}
          {isAdmin ? (
            <NavLink to="/admin" className="header__link header__link--admin" onClick={close}>
              Administrace
            </NavLink>
          ) : null}
          {prihlaseny ? null : (
            <>
              <Link to="/prihlaseni" className="header__link nav-auth" onClick={close}>
                Přihlásit se
              </Link>
              <Link to="/registrace" className="header__link header__link--admin nav-auth" onClick={close}>
                Registrace
              </Link>
            </>
          )}
        </nav>

        <div className="header__search">
          {pathname === "/" ? (
            <a href="#f-q" className="header__link" onClick={close}>Hledat vůni</a>
          ) : (
            <form onSubmit={hledat} role="search">
              <label className="visually-hidden" htmlFor="hlavni-hledani">
                Hledat v katalogu
              </label>
              <input
                id="hlavni-hledani"
                type="search"
                placeholder="Hledat vůni…"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </form>
          )}
        </div>

        <button
          type="button"
          ref={toggle}
          className="nav-toggle"
          aria-label={open ? "Zavřít navigaci" : "Otevřít navigaci"}
          aria-expanded={open}
          aria-controls="hlavni-navigace"
          onClick={() => setOpen((o) => !o)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>

        <div className="header__auth header__auth--end">
          {prihlaseny ? (
            <div className="header__user">
              <span className="header__username" title={user.email}>
                {user.jmeno}
              </span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={odhlasit}>
                Odhlásit
              </button>
            </div>
          ) : (
            <div className="header__guest">
              <Link to="/prihlaseni" className="btn btn--ghost btn--sm" onClick={close}>
                Přihlásit
              </Link>
              <Link to="/registrace" className="btn btn--gold btn--sm" onClick={close}>
                Registrace
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
