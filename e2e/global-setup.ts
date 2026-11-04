import { createTestUser, readTestEnv } from "../src/test/supabase-test-env";
import { loadEnvLocal, saveUsers } from "./fixtures";

export default async function globalSetup() {
  loadEnvLocal();
  const config = readTestEnv();
  if ("skip" in config) throw new Error(`E2E requiere configuración: ${config.skip}`);

  const owner = await createTestUser(config.env, "e2e-owner", { organizationName: "Boda E2E" });
  const other = await createTestUser(config.env, "e2e-otro");
  saveUsers({ owner, other });
}
