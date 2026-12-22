/**
 * Administrátorská škrápina (fáze 7) – brána.role + sdílené taby.
 *
 * Obsah jednotlivých sekcí se vykresluje přes <Outlet /> z vnořených rout
 * v App.tsx. Přístup hlídá backend (get_current_admin na každé routě) –
 * tahle brána je jen UX, aby se administrátorské stránky vůbec neotevíraly
 * neautorizovanému uživateli.
 */
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth";
import { LoadingBox } from "./Status";

const TABY = [
  { to: "/admin/prehled", label: "Přehled" },
  { to: "/admin/objednavky", label: "Objednávky" },
  { to: "/admin/zakaznici", label: "Zákazníci" },
  { to: "/admin/produkty", label: "Produkty" },
  { to: "/admin/sklad", label: "Sklad" },
];

export default function AdminShell() {
  const { status, isAdmin } = useAuth();

  if (status === "loading") return <LoadingBox text="Ověřuji oprávnění…" />;
  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Administrace</h1>
        <p>
          Tato sekce je vyhrazená administrátorům. Přihlaste se účtem s rolí
          administrátora.
        </p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  return (
    <div className="admin">
      <div className="admin-heading">Administrace</div>
      <nav className="admin-tabs" aria-label="Sekce administrace">
        {TABY.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `admin-tab${isActive ? " is-active" : ""}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
