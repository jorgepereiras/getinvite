import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type Database } from "@/lib/supabase/database.types";

/**
 * Utilidades para pruebas de integración y E2E contra el proyecto Supabase de
 * DESARROLLO. Usan la clave secreta SOLO en el proceso de pruebas (nunca en la app)
 * para crear y eliminar usuarios de prueba.
 */

export type TestEnv = {
  url: string;
  publishableKey: string;
  secretKey: string;
};

/** Devuelve la configuración o un motivo para omitir las pruebas. */
export function readTestEnv(): { env: TestEnv } | { skip: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const allowedRef = process.env.INTEGRATION_ALLOWED_PROJECT_REF;

  if (!url || !publishableKey || !secretKey) {
    return { skip: "Faltan NEXT_PUBLIC_SUPABASE_URL, la clave publishable o SUPABASE_SECRET_KEY." };
  }
  if (!allowedRef) {
    return { skip: "Define INTEGRATION_ALLOWED_PROJECT_REF con el ref del proyecto de desarrollo." };
  }
  const ref = new URL(url).hostname.split(".")[0];
  if (ref !== allowedRef) {
    throw new Error(
      `Protección: la URL apunta al proyecto "${ref}", distinto de INTEGRATION_ALLOWED_PROJECT_REF. No se ejecutan pruebas.`,
    );
  }
  return { env: { url, publishableKey, secretKey } };
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

export function adminClient(env: TestEnv): SupabaseClient<Database> {
  return createClient<Database>(env.url, env.secretKey, clientOptions);
}

export function anonClient(env: TestEnv): SupabaseClient<Database> {
  return createClient<Database>(env.url, env.publishableKey, clientOptions);
}

export type TestUser = {
  id: string;
  email: string;
  password: string;
  organizationId: string;
};

const RUN_ID = Math.random().toString(36).slice(2, 8);

/** Crea un usuario de prueba (correo confirmado salvo que se indique) y devuelve su organización. */
export async function createTestUser(
  env: TestEnv,
  label: string,
  { confirmed = true, organizationName }: { confirmed?: boolean; organizationName?: string } = {},
): Promise<TestUser> {
  const admin = adminClient(env);
  const email = `test.${label}.${RUN_ID}@example.test`;
  const password = `Prueba-${RUN_ID}-123`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: confirmed,
    user_metadata: { full_name: `Prueba ${label}`, organization_name: organizationName },
  });
  if (error || !data.user) throw error ?? new Error("No se creó el usuario de prueba");

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("last_organization_id")
    .eq("id", data.user.id)
    .single();
  if (profileError || !profile.last_organization_id) {
    throw profileError ?? new Error("El trigger no creó la organización");
  }
  return { id: data.user.id, email, password, organizationId: profile.last_organization_id };
}

/**
 * Crea un evento de prueba con la clave secreta. Desde ADR-032 solo el
 * superadmin (con MFA) crea eventos; las pruebas que no prueban ese flujo
 * preparan sus datos así.
 */
export async function createTestEvent(
  env: TestEnv,
  fields: Database["public"]["Tables"]["events"]["Insert"],
): Promise<string> {
  const { data, error } = await adminClient(env).from("events").insert(fields).select("id").single();
  if (error) throw error;
  return data.id;
}

/** Inicia una sesión NUEVA (usar solo cuando la prueba modifica la sesión, p. ej. signOut). */
export async function freshSignedInClient(env: TestEnv, user: TestUser): Promise<SupabaseClient<Database>> {
  const client = anonClient(env);
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw error;
  return client;
}

const sessions = new Map<string, Promise<SupabaseClient<Database>>>();

/**
 * Cliente autenticado como el usuario indicado (clave publishable + sesión real).
 * Se reutiliza una sesión por usuario: Supabase Auth limita los inicios de sesión
 * por IP, y crear uno por prueba agota ese límite.
 */
export function signedInClient(env: TestEnv, user: TestUser): Promise<SupabaseClient<Database>> {
  let session = sessions.get(user.id);
  if (!session) {
    session = freshSignedInClient(env, user);
    sessions.set(user.id, session);
  }
  return session;
}

/**
 * Elimina usuarios de prueba y sus organizaciones. Primero las organizaciones
 * (si no, la regla del último owner impediría borrar el usuario).
 */
export async function deleteTestUsers(env: TestEnv, users: TestUser[]): Promise<void> {
  const admin = adminClient(env);
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return;
  const { data: memberships } = await admin
    .from("organization_members")
    .select("organization_id")
    .in("user_id", ids)
    .eq("role", "owner");
  const orgIds = [...new Set((memberships ?? []).map((row) => row.organization_id))];
  if (orgIds.length) {
    // Un fallo de Storage no debe impedir limpiar la base: los archivos que
    // queden los recoge `npm run storage:orphans` (eventos inexistentes).
    await removeOrganizationFiles(env, orgIds).catch((error: unknown) => {
      console.warn(`Limpieza de Storage incompleta: ${error instanceof Error ? error.message : String(error)}`);
    });
    // Los eventos impiden borrar la organización (FK RESTRICT): se eliminan primero.
    const events = await admin.from("events").delete().in("organization_id", orgIds);
    if (events.error) console.warn(`No se eliminaron eventos de prueba: ${events.error.message}`);
    const orgs = await admin.from("organizations").delete().in("id", orgIds);
    if (orgs.error) console.warn(`No se eliminaron organizaciones de prueba: ${orgs.error.message}`);
  }
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.warn(`No se eliminó el usuario de prueba ${id}: ${error.message}`);
  }
}

/** Borra los archivos de Storage de las organizaciones de prueba (org/{id}/event/{evento}/…). */
export async function removeOrganizationFiles(env: TestEnv, orgIds: string[]): Promise<number> {
  const storage = adminClient(env).storage.from("event-media");
  let removed = 0;
  for (const orgId of orgIds) {
    const { data: events } = await storage.list(`org/${orgId}/event`, { limit: 1000 });
    for (const folder of events ?? []) {
      const prefix = `org/${orgId}/event/${folder.name}`;
      const { data: files } = await storage.list(prefix, { limit: 1000 });
      const paths = (files ?? []).map((file) => `${prefix}/${file.name}`);
      if (paths.length) {
        await storage.remove(paths);
        removed += paths.length;
      }
    }
  }
  return removed;
}
