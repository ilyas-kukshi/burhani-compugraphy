import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const src = (pkg: string) => fileURLToPath(new URL(`./packages/${pkg}/src/index.ts`, import.meta.url));

/** Tests run against package sources, so nothing needs building first. */
const alias = {
  "@bc/contracts": src("contracts"),
  "@bc/core/form": fileURLToPath(new URL("./packages/core/src/form.ts", import.meta.url)),
  "@bc/core/assets": fileURLToPath(new URL("./packages/core/assets", import.meta.url)),
  "@bc/core": src("core"),
  "@bc/api-client": src("api-client"),
  "@bc/automation": src("automation"),
  "@bc/ui": src("ui"),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "node",
          environment: "node",
          include: ["packages/{contracts,core,api-client,automation}/src/**/*.test.ts", "apps/backend/src/**/*.test.ts", "apps/desktop/src/main/**/*.test.ts", "tests/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["packages/ui/src/**/*.test.{ts,tsx}", "apps/{web,desktop}/src/**/*.test.{ts,tsx}"],
          // The desktop main process is Node code; it's tested in the node project.
          exclude: ["apps/desktop/src/main/**"],
          setupFiles: ["packages/ui/src/test/setup.ts"],
          css: { modules: { classNameStrategy: "non-scoped" } },
        },
      },
    ],
  },
});
