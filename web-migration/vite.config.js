import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite sirve el frontend y reenvía las rutas /api al servidor Node local.
export default defineConfig({
  root: "frontend",
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:4173" } },
  build: { outDir: "dist", emptyOutDir: true },
});
