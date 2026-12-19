import { Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import CatalogPage from "./pages/CatalogPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <div className="app">
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/produkt/:id" element={<ProductDetailPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="footer">
        <p>
          E-shop s parfémy · <a href="/docs" title="Otevře Swagger dokumentaci API">
            dokumentace API
          </a>{" "}
          · data načtena z MySQL schématu <code>eshop_parfemy</code> přes FastAPI
        </p>
      </footer>
    </div>
  );
}
