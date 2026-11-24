import fs from "node:fs";
import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

// Vitest only: the app is built by Next.js (ADR-0014); Vite is the test runner's engine.
// On Windows the working directory may have a lower-case drive letter (`d:\…`: the VS Code terminal). The real path
// (canonical casing) for the root and the alias keeps a single module graph (one copy of React).
const webRoot = fs.realpathSync.native(import.meta.dirname);

export default defineConfig({
  root: webRoot,
  resolve: {
    alias: {
      "@": path.join(webRoot, "src"),
      // The server loaders (src/server) are tested in jsdom against mockApi; the guard package would throw there.
      "server-only": path.join(webRoot, "src/test/server-only.ts"),
    },
  },
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // Playwright tests (npm run e2e, npm run e2e:ssr), not unit tests.
    exclude: [...configDefaults.exclude, "e2e/**", ".next/**"],
  },
});
