"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getOrganizationAccess,
  hasRole,
  listMyOrganizations,
} from "./data/queries";
import { createOrganizationSchema, organizationIdSchema, renameOrganizationSchema } from "./schemas";

function validationError(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

/** Renombrar organización: solo owner (verificado aquí y por RLS). */
export async function renameOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = renameOrganizationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const access = await getOrganizationAccess(parsed.data.organizationId);
    // Mismo mensaje si no es miembro o no es owner: no se revela la existencia.
    if (!access || !hasRole(access, ["owner"])) {
      return fail("FORBIDDEN", "No tienes permiso para modificar esta organización.");
    }
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("organizations")
      .update({ name: parsed.data.name })
      .eq("id", access.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data?.length) return fail("FORBIDDEN", "No tienes permiso para modificar esta organización.");
  } catch (error) {
    return toActionError(error);
  }

  revalidatePath(`/app/${parsed.data.organizationId}`, "layout");
  return ok(undefined, "Nombre actualizado.");
}

/**
 * Crea la organización inicial. Solo procede si el usuario NO pertenece a
 * ninguna (DB-03); la base lo vuelve a verificar en `create_initial_organization`.
 */
export async function createInitialOrganization(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = createOrganizationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  let organizationId: string;
  try {
    const existing = await listMyOrganizations();
    if (existing.length > 0) {
      return fail("CONFLICT", "Ya perteneces a una organización.");
    }
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_initial_organization", {
      p_name: parsed.data.name,
    });
    if (error) return toActionError(error);
    organizationId = data;
  } catch (error) {
    return toActionError(error);
  }

  redirect(`/app/${organizationId}`);
}

/** Cambiar de organización activa: se guarda como preferencia y se navega a ella. */
export async function switchOrganization(formData: FormData): Promise<void> {
  const parsedId = organizationIdSchema.safeParse(formData.get("organizationId"));
  if (!parsedId.success) redirect("/app");

  // Verifica pertenencia con la sesión; si no es miembro vuelve a /app.
  const access = await getOrganizationAccess(parsedId.data);
  if (!access) redirect("/app");
  const supabase = await createSupabaseServerClient();
  // La política RLS de profiles exige además ser miembro de last_organization_id.
  await supabase
    .from("profiles")
    .update({ last_organization_id: access.id })
    .eq("id", access.userId);

  redirect(`/app/${access.id}`);
}
