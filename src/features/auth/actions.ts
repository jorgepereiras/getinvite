"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { resolveDefaultOrganizationId } from "@/features/organizations/data/queries";
import { ROUTES, safeNextPath } from "@/lib/auth/redirects";
import { publicEnv } from "@/lib/env";
import { PUBLIC_SIGNUP_ENABLED } from "@/lib/features";
import { type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  emailOnlySchema,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

/**
 * Server Actions de autenticación (F-01). Cada acción es un endpoint público:
 * valida en servidor, no confía en datos del navegador y devuelve mensajes
 * genéricos que no revelan si un correo está registrado.
 */

function confirmUrl(next: string): string {
  const url = new URL("/auth/confirm", publicEnv.siteUrl);
  url.searchParams.set("next", next);
  return url.toString();
}

function validationError(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!PUBLIC_SIGNUP_ENABLED) return fail("FORBIDDEN", "El registro está cerrado. El equipo de getinvite crea tu cuenta al contratar tu invitación.");
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  const { email, password, fullName, organizationName } = parsed.data;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: confirmUrl(ROUTES.app),
        data: { full_name: fullName, organization_name: organizationName ?? null },
      },
    });
    // "Correo ya registrado" se trata igual que un alta nueva (no revelar cuentas).
    if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
      return toActionError(error);
    }
  } catch (error) {
    return toActionError(error);
  }

  redirect(`${ROUTES.verifyEmail}?sent=signup`);
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  const next = safeNextPath(parsed.data.next);
  let unconfirmed = false;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error?.code === "email_not_confirmed") unconfirmed = true;
    else if (error) return toActionError(error);
  } catch (error) {
    return toActionError(error);
  }

  // `redirect` se llama fuera del try: lanza internamente y no debe capturarse.
  redirect(unconfirmed ? `${ROUTES.verifyEmail}?sent=unconfirmed` : next);
}

export async function resendConfirmation(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: parsed.data.email,
      options: { emailRedirectTo: confirmUrl(ROUTES.app) },
    });
    if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
      return toActionError(error);
    }
  } catch (error) {
    return toActionError(error);
  }
  // Respuesta idéntica exista o no la cuenta.
  return ok(undefined, "Si hay una cuenta pendiente con ese correo, te enviamos un nuevo enlace.");
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: confirmUrl(ROUTES.resetPassword),
    });
    if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
      return toActionError(error);
    }
  } catch (error) {
    return toActionError(error);
  }
  return ok(undefined, "Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.");
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const supabase = await createSupabaseServerClient();
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims?.sub) {
      return fail(
        "UNAUTHENTICATED",
        "El enlace expiró o ya se usó. Solicita uno nuevo para cambiar tu contraseña.",
      );
    }
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) return toActionError(error);
    // Si era una contraseña temporal del superadmin, ya no hace falta cambiarla.
    const { error: flagError } = await supabase.rpc("complete_password_change");
    if (flagError) return toActionError(flagError);
  } catch (error) {
    return toActionError(error);
  }

  // Con contraseña temporal, el enrutador del cliente guardó la redirección
  // /app → esta página; se va directo a la organización (ruta no visitada) y
  // se invalida la caché del enrutador. Solo /app: con "/" se invalidarían también
  // las demos estáticas (/plantillas/*), que no se regeneran y responderían 500.
  revalidatePath("/app", "layout");
  const organizationId = await resolveDefaultOrganizationId().catch(() => null);
  redirect(organizationId ? `/app/${organizationId}?password=updated` : `${ROUTES.app}?password=updated`);
}
