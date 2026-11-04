import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestUser } from "../src/test/supabase-test-env";

/** Usuarios creados por global-setup (archivo ignorado por Git). */
export type E2EUsers = {
  /** Superadministrador de plataforma (sin MFA al inicio). */
  superadmin: TestUser;
  owner: TestUser;
  other: TestUser;
  /** Usuario para las pruebas de eventos (organización propia). */
  planner: TestUser;
  /** Evento de `other` (para probar el aislamiento). */
  otherEventId: string;
  /** Evento PUBLICADO de `other` (invitación pública y Open Graph). */
  publishedSlug: string;
  /** Borrador del `planner` (vista previa). */
  plannerDraftId: string;
  /** Evento del `planner` para el editor (listo para publicar). */
  editorEventId: string;
  editorSlug: string;
  /** Evento del `planner` para la gestión de invitados (vacío al inicio). */
  guestsEventId: string;
  /** Grupo del evento de `other` (aislamiento). */
  otherGroupId: string;
};

const DIR = join(__dirname, ".auth");
const FILE = join(DIR, "users.json");
/** Sesión guardada del usuario `planner` (proyecto `setup` de Playwright). */
export const PLANNER_STATE = join(DIR, "planner.json");

export function loadEnvLocal(): void {
  const envFile = join(__dirname, "..", ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

export function saveUsers(users: E2EUsers): void {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(users), "utf8");
}

export function readUsers(): E2EUsers | null {
  return existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as E2EUsers) : null;
}
