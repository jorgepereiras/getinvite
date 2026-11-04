import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/env.server";
import { type Database } from "./database.types";

/**
 * API administrativa de Supabase Auth con la clave SECRETA (ADR-032).
 *
 * Reglas:
 * - Solo se importa desde src/features/platform-admin/ (regla de ESLint).
 * - Cada acción que la use verifica antes `requirePlatformAdmin()` /
 *   `hasPlatformAccess()` (superadmin con MFA).
 * - Expone solo operaciones concretas; nunca el cliente completo.
 */
function client() {
  const { url } = getSupabasePublicConfig();
  return createClient<Database>(url, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type CreatedAuthUser = { id: string; organizationId: string };

/**
 * Crea un usuario con el correo ya confirmado y contraseña temporal. El trigger
 * `handle_new_user` crea su perfil y su organización (owner). Devuelve null si
 * el correo ya existe.
 */
export async function adminCreateClientUser(input: {
  email: string;
  password: string;
  fullName: string;
  organizationName: string;
}): Promise<CreatedAuthUser | null> {
  const admin = client();
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName, organization_name: input.organizationName },
  });
  if (error) {
    if (error.code === "email_exists" || error.status === 422) return null;
    throw error;
  }
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", data.user.id)
    .select("last_organization_id")
    .single();
  if (profileError || !profile.last_organization_id) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw profileError ?? new Error("El trigger no creó la organización del cliente.");
  }
  return { id: data.user.id, organizationId: profile.last_organization_id };
}

/** Nueva contraseña temporal para un usuario existente (deberá cambiarla al entrar). */
export async function adminSetTemporaryPassword(userId: string, password: string): Promise<void> {
  const admin = client();
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw error;
  const { error: profileError } = await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
  if (profileError) throw profileError;
}

/**
 * Revierte un alta incompleta (p. ej. falló la creación del evento): borra la
 * organización recién creada y el usuario.
 */
export async function adminRollbackClient(user: CreatedAuthUser): Promise<void> {
  const admin = client();
  await admin.from("events").delete().eq("organization_id", user.organizationId);
  await admin.from("organizations").delete().eq("id", user.organizationId);
  await admin.auth.admin.deleteUser(user.id);
}
