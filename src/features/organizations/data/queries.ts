import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { hasPlatformAccess } from "@/lib/auth/platform";
import { getSessionUser, requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type OrgRole, organizationIdSchema } from "../schemas";

/**
 * Acceso a datos de organizaciones (DAL). Toda consulta:
 * 1. Obtiene el usuario del JWT verificado (nunca del navegador).
 * 2. Filtra por ese usuario y pasa por RLS con su sesión (doble barrera).
 * 3. Devuelve DTOs mínimos.
 */

export type OrganizationSummary = {
  id: string;
  name: string;
  role: OrgRole;
};

export type OrganizationAccess = OrganizationSummary & {
  userId: string;
  /**
   * Modo soporte (ADR-032): superadmin con MFA que NO es miembro. Recibe acceso
   * de owner (la base lo concede vía RLS) y sus escrituras quedan auditadas.
   */
  supportMode?: true;
};

export type OrganizationMemberDTO = {
  userId: string;
  fullName: string;
  email: string;
  role: OrgRole;
  isCurrentUser: boolean;
};

/** Organizaciones a las que pertenece el usuario actual, ordenadas por nombre. */
export const listMyOrganizations = cache(async (): Promise<OrganizationSummary[]> => {
  const user = await requireSessionForData();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organizations!inner(id, name)")
    .eq("user_id", user.id);
  if (error) throw error;

  return data
    .map((row) => ({ id: row.organizations.id, name: row.organizations.name, role: row.role }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
});

/**
 * Membresía del usuario actual en la organización, o `null` si no pertenece.
 * El `organizationId` llega de la URL o de un formulario: se valida como UUID y se
 * comprueba contra la membresía real en la base (con RLS). Uso en Server Actions.
 */
export const getOrganizationAccess = cache(
  async (organizationId: string): Promise<OrganizationAccess | null> => {
    const parsedId = organizationIdSchema.safeParse(organizationId);
    if (!parsedId.success) return null;

    const user = await requireSessionForData();
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("organization_members")
      .select("role, organizations!inner(id, name)")
      .eq("organization_id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return supportAccess(parsedId.data, user.id);

    return {
      id: data.organizations.id,
      name: data.organizations.name,
      role: data.role,
      userId: user.id,
    };
  },
);

/** Acceso de soporte del superadmin a una organización de la que no es miembro. */
async function supportAccess(organizationId: string, userId: string): Promise<OrganizationAccess | null> {
  if (!(await hasPlatformAccess())) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("organizations").select("id, name").eq("id", organizationId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { id: data.id, name: data.name, role: "owner", userId, supportMode: true };
}

/** `true` si la membresía tiene alguno de los roles indicados. */
export function hasRole(access: OrganizationAccess, roles: readonly OrgRole[]): boolean {
  return roles.includes(access.role);
}

/**
 * Para páginas: exige sesión (si no, /login) y pertenencia con el rol indicado.
 * Si no cumple responde 404 para no revelar que la organización existe.
 */
export async function requireOrganizationAccess(
  organizationId: string,
  roles?: readonly OrgRole[],
): Promise<OrganizationAccess> {
  await requireUser(`/app/${organizationId}`);
  const access = await getOrganizationAccess(organizationId);
  if (!access || (roles && !hasRole(access, roles))) notFound();
  return access;
}

/** Miembros de una organización (requiere pertenecer a ella). */
export async function listOrganizationMembers(
  organizationId: string,
): Promise<OrganizationMemberDTO[]> {
  const access = await getOrganizationAccess(organizationId);
  if (!access) throw new AppError("NOT_FOUND", "Organización no encontrada.");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, role, profiles!inner(full_name, email)")
    .eq("organization_id", access.id);
  if (error) throw error;

  const order: Record<OrgRole, number> = { owner: 0, editor: 1, viewer: 2 };
  return data
    .map((row) => ({
      userId: row.user_id,
      fullName: row.profiles.full_name,
      email: row.profiles.email,
      role: row.role,
      isCurrentUser: row.user_id === access.userId,
    }))
    .sort((a, b) => order[a.role] - order[b.role] || a.fullName.localeCompare(b.fullName, "es"));
}

/**
 * Organización a la que debe ir el usuario al entrar a /app:
 * la última usada si sigue siendo miembro; si no, la primera disponible.
 */
export async function resolveDefaultOrganizationId(): Promise<string | null> {
  const user = await requireSessionForData();
  const organizations = await listMyOrganizations();
  if (organizations.length === 0) return null;

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("last_organization_id")
    .eq("id", user.id)
    .maybeSingle();

  const last = profile?.last_organization_id;
  const lastIsValid = last && organizations.some((org) => org.id === last);
  return lastIsValid ? last : (organizations[0]?.id ?? null);
}

/** En la capa de datos la ausencia de sesión es un error tipado (las páginas redirigen antes). */
async function requireSessionForData() {
  const user = await getSessionUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Tu sesión expiró. Vuelve a iniciar sesión.");
  return user;
}
