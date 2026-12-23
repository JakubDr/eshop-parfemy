import { ZapomenuteHeslo, NastavitHeslo } from "./pages/PasswordPages";
import { useLayoutEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from "react-router-dom";
import { useAuth } from "./auth";
import Header from "./components/Header";
import AdminShell from "./components/AdminShell";
import { LogoMark } from "./components/Logo";
import CatalogPage from "./pages/CatalogPage";
import BrandsPage from "./pages/BrandsPage";
import ProjectPage from "./pages/ProjectPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import AccountPage from "./pages/AccountPage";
import PaymentSimulatorPage from "./pages/PaymentSimulatorPage";
import DemoVydajnaPage from "./pages/DemoVydajnaPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminOrdersPage from "./pages/AdminOrdersPage";
import AdminOrderDetailPage from "./pages/AdminOrderDetailPage";
import AdminCustomersPage from "./pages/AdminCustomersPage";
import AdminCustomerDetailPage from "./pages/AdminCustomerDetailPage";
import AdminProductsPage from "./pages/AdminProductsPage";
import AdminProductDetailPage from "./pages/AdminProductDetailPage";
import AdminProductNewPage from "./pages/AdminProductNewPage";
import AdminStockPage from "./pages/AdminStockPage";
import NotFoundPage from "./pages/NotFoundPage";

/**
 * Stará adresa detailu objednávky (/admin/objednavka/:id) z fáze 2 musí
 * fungovat i po přejmenování na /admin/objednavky/:id – odkazy z docs
 * i záložky přežijí přes redirect.
 */
function StaraAdresaObjednavky() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/admin/objednavky/${id ?? ""}`} replace />;
}

export default function App() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== "POP") window.scrollTo(0, 0);
  }, [pathname]);

  const { status, isAdmin, user } = useAuth();
  return (
    <div className="app">
      <a href="#obsah" className="skip-link">
        Přeskočit na obsah
      </a>
      <div className="demo-ribbon">
        Školní ukázka e-shopu · Fiktivní zboží a účty, bez skutečných plateb.
      </div>
      <Header />
      <main className="container" id="obsah" tabIndex={-1}>
        <Routes key={user?.uzivatel_id ?? "host"}>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/znacky" element={<BrandsPage />} />
          <Route path="/projekt" element={<ProjectPage />} />
          <Route path="/produkt/:id" element={<ProductDetailPage />} />
          <Route path="/kosik" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/objednavky" element={<OrdersPage />} />
          <Route path="/host/objednavka/:id" element={<OrderDetailPage host />} />
          <Route path="/objednavka/:id/platba" element={<PaymentSimulatorPage />} />
          <Route path="/host/objednavka/:id/platba" element={<PaymentSimulatorPage host />} />
          <Route path="/objednavka/:id" element={<OrderDetailPage />} />
          <Route path="/ucet" element={<AccountPage />} />
          <Route path="/prihlaseni" element={<LoginPage />} />
          <Route path="/zapomenute-heslo" element={<ZapomenuteHeslo />} />
          <Route path="/nove-heslo" element={<NastavitHeslo />} />
          <Route path="/registrace" element={<RegisterPage />} />
          <Route path="/admin" element={<AdminShell />}>
            <Route index element={<Navigate to="/admin/prehled" replace />} />
            <Route path="prehled" element={<AdminDashboardPage />} />
            <Route path="objednavky" element={<AdminOrdersPage />} />
            <Route path="objednavky/:id" element={<AdminOrderDetailPage />} />
            <Route path="zakaznici" element={<AdminCustomersPage />} />
            <Route path="zakaznici/:id" element={<AdminCustomerDetailPage />} />
            <Route path="produkty" element={<AdminProductsPage />} />
            <Route path="produkty/novy" element={<AdminProductNewPage />} />
            <Route path="produkty/:id" element={<AdminProductDetailPage />} />
            <Route path="sklad" element={<AdminStockPage />} />
          </Route>
          <Route path="/admin/objednavka/:id" element={<StaraAdresaObjednavky />} />
          {/* Lokální prototypy (fáze 8A) – jen ve vývojovém buildu, v produkci
              tyto routes neexistují a stránky jsou nedostupné. */}
          {import.meta.env.DEV ? (
            <>
              <Route path="/demo/vydajna" element={<DemoVydajnaPage />} />
            </>
          ) : null}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="footer__inner">
          <div className="footer__brand">
            <LogoMark size={36} />
            <p>
              VELORA – prémiová česká parfumerie. Nabídka vůní známých značek,
              vše česky a přehledně.
            </p>
            <p>Produktové obrázky jsou ilustrační.</p>
          </div>
          <nav className="footer__col" aria-label="Zákaznické odkazy">
            <h4>Nabídka</h4>
            <ul>
              <li><Link to="/">Katalog</Link></li>
              <li><Link to="/znacky">Značky</Link></li>
              <li><Link to="/kosik">Košík</Link></li>
              {status === "anon" && (
                <>
                  <li><Link to="/prihlaseni">Přihlášení</Link></li>
                  <li><Link to="/registrace">Registrace</Link></li>
                </>
              )}
            </ul>
          </nav>
          <nav className="footer__col" aria-label="O projektu">
            <h4>Informace</h4>
            <ul>
              <li><Link to="/projekt">O projektu</Link></li>
              {status === "authed" && <li><Link to="/objednavky">Moje objednávky</Link></li>}
              {status === "authed" && <li><Link to="/ucet">Můj účet</Link></li>}
              {isAdmin && <li><Link to="/admin">Administrace</Link></li>}
            </ul>
          </nav>
        </div>
        <div className="footer__bar">
          <span>© {new Date().getFullYear()} VELORA – školní demonstrační projekt</span>
          <span>Objednávky i platby jsou pouze demonstrační, žádná platební brána.</span>
        </div>
      </footer>
    </div>
  );
}
