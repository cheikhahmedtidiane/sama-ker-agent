import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// En développement, Vite relaie /api vers le serveur FastAPI (port 8001).
// Navigateur, interface et API partagent ainsi la même origine : le cookie de
// session (HttpOnly, SameSite=Strict) circule sans réglage CORS particulier.
// SAMA_KER_API permet de viser un autre serveur (ex. une API de test sur 8002).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": process.env.SAMA_KER_API || "http://127.0.0.1:8001" },
  },
});
