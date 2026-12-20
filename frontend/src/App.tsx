import { Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import CatalogPage from "./pages/CatalogPage";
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
  return (
    <div className="app">
      <div className="demo-ribbon">
        Školní demonstrační projekt – fiktivní zboží, fiktivní účty, žádné skutečné platby
      </div>
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={<CatalogPage />} />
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
        <p>
          Školní demonstrační e-shop s parfémy ·{" "}
          <a href="/docs" title="Otevře interaktivní dokumentaci API">dokumentace API</a> · košík, objednávky a administrace
        </p>
      </footer>
    </div>
  );
}
