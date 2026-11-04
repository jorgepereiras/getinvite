import { defineConfig, devices } from "@playwright/test";

/**
 * E2E contra la app local (`npm run dev`) y el proyecto Supabase de DESARROLLO.
 * global-setup crea usuarios de prueba confirmados (API administrativa) y
 * global-teardown los elimina. Nunca se envían correos reales.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 45_000,
  // El servidor de desarrollo compila cada ruta la primera vez que se visita.
  expect: { timeout: 10_000 },
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: "http://localhost:3000",
    locale: "es-MX",
    trace: "retain-on-failure",
  },
  projects: [
    // Inicia sesión una sola vez (límite de inicios de sesión de Supabase Auth).
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
    { name: "movil", use: { ...devices["Pixel 7"] }, dependencies: ["setup"] },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
