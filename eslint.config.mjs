import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // CLAUDE.md: no usar `any` salvo justificación documentada.
      "@typescript-eslint/no-explicit-any": "error",
      // Sin HTML arbitrario (security-model.md §8).
      "react/no-danger": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { fixStyle: "inline-type-imports" },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Artefactos de pruebas y de Supabase CLI
    "test-results/**",
    "playwright-report/**",
    "supabase/.temp/**",
  ]),
]);

export default eslintConfig;
