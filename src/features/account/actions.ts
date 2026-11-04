"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateProfileSchema } from "./schemas";

/** Actualiza el nombre del usuario actual. El id sale del JWT, nunca del formulario. */
export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updateProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(parsed.error).fieldErrors);
  }

  try {
    const user = await getSessionUser();
    if (!user) return fail("UNAUTHENTICATED", "Tu sesión expiró. Vuelve a iniciar sesión.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", user.id);
    if (error) return toActionError(error);
  } catch (error) {
    return toActionError(error);
  }

  revalidatePath("/app", "layout");
  return ok(undefined, "Tus datos se actualizaron.");
}

/**
 * Cambio de contraseña desde la cuenta: envía un enlace al correo del usuario
 * (screen-specifications.md P-18), lo que además confirma que controla ese correo.
 */
export async function sendPasswordChangeLink(): Promise<FormState> {
  try {
    const user = await getSessionUser();
    if (!user) return fail("UNAUTHENTICATED", "Tu sesión expiró. Vuelve a iniciar sesión.");
    if (!user.email) return fail("VALIDATION", "Tu cuenta no tiene un correo asociado.");
    const supabase = await createSupabaseServerClient();
    const redirectTo = new URL("/auth/confirm", publicEnv.siteUrl);
    redirectTo.searchParams.set("next", "/reset-password");
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: redirectTo.toString(),
    });
    if (error) return toActionError(error);
  } catch (error) {
    return toActionError(error);
  }
  return ok(undefined, "Te enviamos un enlace a tu correo para cambiar la contraseña.");
}
