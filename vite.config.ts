import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative asset paths let the same build work at any GitHub Pages address.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react()],
  build: mode === "sample" ? { assetsInlineLimit: 1_000_000, rolldownOptions: { output: { codeSplitting: false } } } : {},
}));
