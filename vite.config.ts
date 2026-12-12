import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base must match the GitHub Pages sub-path: /<repo-name>/
export default defineConfig({
  plugins: [react()],
  base: "/lookthrough-capital/",
  server: { port: 5178, host: "127.0.0.1" },
});
