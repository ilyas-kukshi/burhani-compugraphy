import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const src = (pkg: string) => fileURLToPath(new URL(`../../packages/${pkg}/src/index.ts`, import.meta.url));

/** Builds the desktop app's screens into dist/renderer, loaded from disk by Electron (hence base "./"). */
export default defineConfig({
  root: fileURLToPath(new URL("./src/renderer", import.meta.url)),
  base: "./",
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL("./dist/renderer", import.meta.url)),
    emptyOutDir: true,
    target: "chrome140",
    // The app's screens, and the payment window's strip (spec 0016).
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./src/renderer/index.html", import.meta.url)),
        pay: fileURLToPath(new URL("./src/renderer/pay.html", import.meta.url)),
      },
    },
  },
  server: { fs: { allow: ["../.."] } },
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
