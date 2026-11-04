import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const PUBLIC_RPC = {
  name: "@/lib/supabase/public-rpc",
  message: "Solo src/features/public-invitation puede usar la clave secreta (ADR-005).",
};
const SUPABASE_ADMIN = {
  name: "@/lib/supabase/admin",
  message: "Solo src/features/platform-admin puede usar la API administrativa de Auth (ADR-032).",
};
const ENV_SERVER = {
  name: "@/lib/env.server",
  message: "Variables de servidor: solo módulos de infraestructura autorizados.",
};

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
  // Clave secreta (ADR-005, ADR-032): cada módulo que la usa solo se importa desde su área.
  // Una entrada por área (las reglas con el mismo nombre se reemplazan, no se suman).
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/features/public-invitation/**",
      "src/features/platform-admin/**",
      "src/lib/supabase/public-rpc.ts",
      "src/lib/supabase/admin.ts",
    ],
    rules: {
      "no-restricted-imports": ["error", { paths: [PUBLIC_RPC, SUPABASE_ADMIN, ENV_SERVER] }],
    },
  },
  {
    files: ["src/features/public-invitation/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { paths: [SUPABASE_ADMIN, ENV_SERVER] }] },
  },
  {
    files: ["src/features/platform-admin/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { paths: [PUBLIC_RPC, ENV_SERVER] }] },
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
