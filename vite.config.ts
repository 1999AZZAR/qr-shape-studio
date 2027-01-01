import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { serviceWorker } from "./src/sw/plugin";

export default defineConfig({
  plugins: [react(), serviceWorker()],
});
