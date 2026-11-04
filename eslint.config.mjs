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
  // ADR-005: la clave secreta solo se usa desde la capa de datos de la invitación pública.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/features/public-invitation/**", "src/lib/supabase/public-rpc.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/supabase/public-rpc",
              message: "Solo src/features/public-invitation puede usar la clave secreta (ADR-005).",
            },
            {
              name: "@/lib/env.server",
              message: "Variables de servidor: solo módulos de infraestructura autorizados.",
            },
          ],
        },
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
