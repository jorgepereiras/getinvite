import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser, requireUser, type SessionUser } from "./session";

/**
 * Rol de plataforma (ADR-032). El superadmin está en `platform_operators` y su
 * acceso total solo se activa con MFA (sesión `aal2`): la base lo exige en
 * `private.is_platform_admin()`; aquí solo se decide a dónde enviar al usuario.
 */
export type PlatformRole = { isAdmin: boolean; mfa: boolean };

const roleSchema = z.object({ isAdmin: z.boolean(), mfa: z.boolean() });
const NO_ROLE: PlatformRole = { isAdmin: false, mfa: false };

export const ADMIN_ROUTES = { home: "/admin", mfa: "/admin/mfa" } as const;

export const getPlatformRole = cache(async (): Promise<PlatformRole> => {
  const user = await getSessionUser();
  if (!user) return NO_ROLE;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_my_platform_role");
  if (error) throw error;
  const parsed = roleSchema.safeParse(data);
  return parsed.success ? parsed.data : NO_ROLE;
});

/** `true` solo con superadmin + MFA verificada en esta sesión. */
export async function hasPlatformAccess(): Promise<boolean> {
  const role = await getPlatformRole();
  return role.isAdmin && role.mfa;
}

/**
 * Páginas del panel /admin: sin sesión → /login; sin rol → 404 (no revela que
 * existe); con rol pero sin MFA → /admin/mfa.
 */
export async function requirePlatformAdmin(): Promise<SessionUser> {
  const user = await requireUser(ADMIN_ROUTES.home);
  const role = await getPlatformRole();
  if (!role.isAdmin) notFound();
  if (!role.mfa) redirect(ADMIN_ROUTES.mfa);
  return user;
}

export type PlatformAuditAction =
  | "support.open"
  | "support.view"
  | "support.view_guests"
  | "support.view_group"
  | "support.view_bank_accounts"
  | "support.export_guests"
  | "support.view_responses"
  | "admin.view_organization"
  | "admin.view_user"
  | "admin.create_client"
  | "admin.create_event"
  | "admin.reset_password";

/**
 * Registra en la bitácora una lectura sensible o acción del panel. Nunca rompe
 * la página: si falla, se registra en los logs del servidor.
 */
export async function logPlatformAccess(
  action: PlatformAuditAction,
  target: { organizationId?: string; entity?: string; entityId?: string; details?: Record<string, string | number | boolean> } = {},
): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("log_platform_access", {
      p_action: action,
      p_organization_id: target.organizationId,
      p_entity: target.entity,
      p_entity_id: target.entityId,
      p_details: target.details ?? {},
    });
    if (error) throw error;
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "platform_audit_failed", action, message: error instanceof Error ? error.message : String(error) }));
  }
}
