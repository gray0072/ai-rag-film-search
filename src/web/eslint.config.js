import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores([
    ".next",
    "next-env.d.ts",
    "coverage",
    "test-results",
    "playwright-report",
    "src/api/schema.d.ts",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat["recommended-latest"],
      nextPlugin.configs["core-web-vitals"],
    ],
    languageOptions: {
      ecmaVersion: 2023,
      // Client components run in the browser, server components and the proxy in Node.
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Numbers and other primitives in template strings are fine.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // `const { omitted, ...rest } = props` leaves `omitted` out of `rest` on purpose.
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    // NFR-10: no hard-coded user-facing text. Letters in JSX text or in the text attributes below must
    // come from the i18n resources (t("…")). Punctuation and separators (" · ", "(", "#") are allowed.
    files: ["src/**/*.tsx"],
    ignores: ["src/**/*.test.tsx", "src/test/**", "src/components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXText[value=/\\p{L}/u]",
          message: "User-facing text goes to the i18n resources (en, ru, sv): use t().",
        },
        {
          selector:
            "JSXAttribute[name.name=/^(alt|title|placeholder|aria-label|aria-description)$/] > Literal[value=/\\p{L}/u]",
          message: "User-facing text goes to the i18n resources (en, ru, sv): use t().",
        },
      ],
    },
  },
  {
    files: ["eslint.config.js", "postcss.config.mjs", "e2e/**/*.mjs", "scripts/**/*.mjs"],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  // Formatting is Prettier's job.
  prettier,
]);
