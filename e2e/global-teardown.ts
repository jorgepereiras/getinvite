import { rmSync } from "node:fs";
import { join } from "node:path";
import { deleteTestUsers, readTestEnv } from "../src/test/supabase-test-env";
import { loadEnvLocal, readUsers } from "./fixtures";

export default async function globalTeardown() {
  loadEnvLocal();
  const config = readTestEnv();
  const users = readUsers();
  if ("env" in config && users) {
    await deleteTestUsers(config.env, [users.owner, users.other, users.planner, users.superadmin]);
  }
  rmSync(join(__dirname, ".auth"), { recursive: true, force: true });
}
