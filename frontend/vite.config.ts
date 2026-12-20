import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Frontend volá relativne cesty `/api/...`; Vite dev server je proxyuje na
// backend. Cíl proxy bereme z env promenne VITE_API_PROXY (v Compose
// nastaveno na http://backend:8000, lokalne bez Dockeru na http://localhost:8001).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react()],
    server: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: env.VITE_API_PROXY || "http://localhost:8001",
          changeOrigin: true,
        },
        // Rychlá pomůcka pro ladění – Swagger UI FastAPI je dostupné i zde,
        // aby odkaz v patičce fungoval stejně jako v produkci přes nginx.
        "/docs": {
          target: env.VITE_API_PROXY || "http://localhost:8001",
          changeOrigin: true,
        },
        "/openapi.json": {
          target: env.VITE_API_PROXY || "http://localhost:8001",
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
    },
  };
});
