import { adminClient, createTestUser, readTestEnv } from "../src/test/supabase-test-env";
import { loadEnvLocal, saveUsers } from "./fixtures";

export default async function globalSetup() {
  loadEnvLocal();
  const config = readTestEnv();
  if ("skip" in config) throw new Error(`E2E requiere configuración: ${config.skip}`);

  const owner = await createTestUser(config.env, "e2e-owner", { organizationName: "Boda E2E" });
  const other = await createTestUser(config.env, "e2e-otro");
  const planner = await createTestUser(config.env, "e2e-planner", { organizationName: "Planner E2E" });

  // Evento de otra organización, creado con la API administrativa (solo pruebas).
  const { data, error } = await adminClient(config.env)
    .from("events")
    .insert({
      organization_id: other.organizationId,
      type: "xv",
      name: "Evento ajeno E2E",
      slug: `ajeno-${other.id.slice(0, 8)}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${new Date().getFullYear() + 1}-09-20T19:00`,
    })
    .select("id")
    .single();
  if (error) throw error;

  saveUsers({ owner, other, planner, otherEventId: data.id });
}
