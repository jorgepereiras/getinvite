import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

/**
 * Dos proyectos:
 * - unit: lógica pura, sin red ni base de datos (`npm test`).
 * - integration: contra el proyecto Supabase de DESARROLLO usando .env.local
 *   (`npm run test:integration`). Crea usuarios de prueba y los elimina al terminar.
 */
export default defineConfig(({ mode }) => ({
  resolve: { alias: { "@": src } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/**/*.integration.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["src/**/*.integration.test.ts"],
          env: loadEnv(mode, process.cwd(), ""),
          testTimeout: 30_000,
          hookTimeout: 60_000,
          // Una sola ejecución a la vez: comparten el proyecto de desarrollo.
          fileParallelism: false,
        },
      },
    ],
  },
}));
