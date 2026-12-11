import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const src = (pkg: string) => fileURLToPath(new URL(`../../packages/${pkg}/src/index.ts`, import.meta.url));

export default defineConfig({
  plugins: [react()],
  // The location lists and template live in packages/core; allow the dev server to read them.
  server: {
    fs: { allow: ["../.."] },
    // In development the backend runs on :8080; the website calls it on the same address, as in production.
    proxy: { "/api": "http://localhost:8080" },
  },
  resolve: {
    alias: {
      "@bc/contracts": src("contracts"),
      "@bc/core/assets": fileURLToPath(new URL("../../packages/core/assets", import.meta.url)),
      "@bc/core/form": fileURLToPath(new URL("../../packages/core/src/form.ts", import.meta.url)),
      "@bc/core": src("core"),
      "@bc/api-client": src("api-client"),
      "@bc/ui/tokens.css": fileURLToPath(new URL("../../packages/ui/src/tokens.css", import.meta.url)),
      "@bc/ui": src("ui"),
    },
  },
});
