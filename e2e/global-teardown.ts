import { rmSync } from "node:fs";
import { join } from "node:path";
import { adminClient, deleteTestUsers, readTestEnv } from "../src/test/supabase-test-env";
import { loadEnvLocal, readExtraUsers, readUsers } from "./fixtures";

export default async function globalTeardown() {
  loadEnvLocal();
  const config = readTestEnv();
  const users = readUsers();
  if ("env" in config && users) {
    await deleteTestUsers(config.env, [users.owner, users.other, users.planner, users.superadmin]);
    // Usuarios creados por las pruebas (solo correos de prueba @example.test).
    const extra = readExtraUsers().filter((email) => /^test\.e2e-[a-z-]+\.[a-z0-9]+@example\.test$/.test(email));
    if (extra.length) {
      const { data } = await adminClient(config.env).from("profiles").select("id, email, last_organization_id").in("email", extra);
      await deleteTestUsers(
        config.env,
        (data ?? []).map((row) => ({ id: row.id, email: row.email, password: "", organizationId: row.last_organization_id ?? "" })),
      );
    }
  }
  rmSync(join(__dirname, ".auth"), { recursive: true, force: true });
}
