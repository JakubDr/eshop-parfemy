import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./auth";
import { CartProvider } from "./cart";
import App from "./App";
import "./styles.css";

// StrictMode v DEV dvakrát volá efekty – díky AbortSignalu to harmless.
// Pořadí providerů: AuthProvider MUSÍ být nad CartProviderem (košík čte auth).
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
