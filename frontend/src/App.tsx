import { useLayoutEffect } from "react";
import { Link, Route, Routes, useLocation, useNavigationType } from "react-router-dom";
import { useAuth } from "./auth";
import Header from "./components/Header";
import { LogoMark } from "./components/Logo";
import CatalogPage from "./pages/CatalogPage";
import BrandsPage from "./pages/BrandsPage";
import ProjectPage from "./pages/ProjectPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AdminOrdersPage from "./pages/AdminOrdersPage";
import AdminOrderDetailPage from "./pages/AdminOrderDetailPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== "POP") window.scrollTo(0, 0);
  }, [pathname]);

  const { status, isAdmin } = useAuth();
  return (
    <div className="app">
      <a href="#obsah" className="skip-link">
        Přeskočit na obsah
      </a>
      <div className="demo-ribbon">
        Školní demonstrační projekt – fiktivní zboží, fiktivní účty, žádné skutečné platby
      </div>
      <Header />
      <main className="container" id="obsah" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/znacky" element={<BrandsPage />} />
          <Route path="/projekt" element={<ProjectPage />} />
          <Route path="/produkt/:id" element={<ProductDetailPage />} />
          <Route path="/kosik" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/objednavky" element={<OrdersPage />} />
          <Route path="/objednavka/:id" element={<OrderDetailPage />} />
          <Route path="/prihlaseni" element={<LoginPage />} />
          <Route path="/registrace" element={<RegisterPage />} />
          <Route path="/admin" element={<AdminOrdersPage />} />
          <Route path="/admin/objednavka/:id" element={<AdminOrderDetailPage />} />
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
