"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { joinLocal } from "@/features/events/domain/datetime";
import { SLUG_PATTERN, slugify } from "@/features/events/domain/slug";
import { hasPlatformAccess, logPlatformAccess } from "@/lib/auth/platform";
import { publicEnv } from "@/lib/env";
import { type ActionResult, type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { adminCreateClientUser, adminRollbackClient, adminSetTemporaryPassword } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateTemporaryPassword } from "./domain/password";
import { defaultSubscriptionEnd, endOfDayInZone } from "./domain/subscription";
import { createClientEventSchema, createClientSchema, resetPasswordSchema, subscriptionSchema } from "./schemas";

/**
 * Acciones del panel de plataforma (ADR-032). Todas verifican superadmin con
 * MFA en el servidor; la base lo vuelve a exigir (RLS / RPC `admin_*`).
 */

const NO_ACCESS = "Tu sesión de administración no es válida. Vuelve a verificar tu acceso.";

export type ClientCredentials = {
  fullName: string;
  email: string;
  password: string;
  loginUrl: string;
  organizationId: string;
  eventId: string | null;
};

function validation(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

const formObject = (formData: FormData) => Object.fromEntries(formData.entries());
const loginUrl = () => new URL("/login", publicEnv.siteUrl).toString();

/** Abrir una organización en modo soporte: registra la entrada y lleva al panel del cliente. */
export async function openSupportMode(formData: FormData): Promise<void> {
  const organizationId = z.uuid().safeParse(formData.get("organizationId"));
  if (!organizationId.success || !(await hasPlatformAccess())) redirect("/admin");
  await logPlatformAccess("support.open", { organizationId: organizationId.data });
  redirect(`/app/${organizationId.data}`);
}

// ---------------------------------------------------------------------------
// Eventos y suscripción
// ---------------------------------------------------------------------------
type EventInput = {
  type: "wedding" | "xv";
  eventName: string;
  slug: string;
  date: string;
  time: string;
  timezone: string;
  activate: boolean;
  until?: string;
  reference: string;
};

/** Slug elegido (si está libre) o uno generado a partir del nombre. */
async function resolveSlug(input: EventInput): Promise<{ slug: string } | { error: string }> {
  const supabase = await createSupabaseServerClient();
  const isFree = async (slug: string) => {
    const { data, error } = await supabase.rpc("is_slug_available", { p_slug: slug });
    if (error) throw error;
    return data === true;
  };
  if (input.slug) return (await isFree(input.slug)) ? { slug: input.slug } : { error: "Ese enlace ya está en uso. Prueba con otro o déjalo vacío." };

  let base = slugify(`${input.eventName} ${input.date.slice(0, 4)}`).slice(0, 52).replace(/-+$/, "");
  if (!SLUG_PATTERN.test(base)) base = `evento-${input.date.slice(0, 4)}`;
  if (await isFree(base)) return { slug: base };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    if (await isFree(candidate)) return { slug: candidate };
  }
  return { error: "No pudimos generar un enlace libre. Escribe uno." };
}

/** Crea el evento en la organización del cliente (sin que el superadmin sea miembro). */
async function createEventFor(organizationId: string, input: EventInput): Promise<{ eventId: string } | { fieldError: [string, string] }> {
  const slug = await resolveSlug(input);
  if ("error" in slug) return { fieldError: ["slug", slug.error] };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("events")
    .insert({
      organization_id: organizationId,
      type: input.type,
      name: input.eventName,
      slug: slug.slug,
      timezone: input.timezone,
      starts_at_local: joinLocal(input.date, input.time),
    })
    .select("id")
    .single();
  if (error) throw error;

  if (input.activate) {
    const until = input.until || defaultSubscriptionEnd(input.date);
    const { error: subError } = await supabase.rpc("admin_set_event_subscription", {
      p_event_id: data.id,
      p_active: true,
      p_until: endOfDayInZone(until, input.timezone),
      p_reference: input.reference,
      p_notes: "Alta del evento",
    });
    if (subError) throw subError;
  }
  return { eventId: data.id };
}

/**
 * Alta de cliente: usuario con contraseña temporal (cambio obligatorio al
 * entrar), su organización y su primer evento. Devuelve las credenciales UNA
 * sola vez; no se guardan en ningún otro lugar.
 */
export async function createClientAccount(_prev: FormState<ClientCredentials>, formData: FormData): Promise<FormState<ClientCredentials>> {
  if (!(await hasPlatformAccess())) return fail("FORBIDDEN", NO_ACCESS);
  const parsed = createClientSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  const input = parsed.data;

  const password = generateTemporaryPassword();
  let created: Awaited<ReturnType<typeof adminCreateClientUser>> = null;
  try {
    created = await adminCreateClientUser({
      email: input.email,
      password,
      fullName: input.fullName,
      organizationName: input.organizationName || input.fullName,
    });
    if (!created) {
      return fail("CONFLICT", "Ya existe una cuenta con ese correo.", {
        email: ["Ya existe una cuenta con ese correo. Búscala en Usuarios para agregarle un evento."],
      });
    }
    const event = await createEventFor(created.organizationId, input);
    if ("fieldError" in event) {
      await adminRollbackClient(created);
      const [field, message] = event.fieldError;
      return fail("VALIDATION", message, { [field]: [message] });
    }
    await logPlatformAccess("admin.create_client", { organizationId: created.organizationId, entity: "events", entityId: event.eventId });
    revalidatePath("/admin", "layout");
    return ok({
      fullName: input.fullName,
      email: input.email,
      password,
      loginUrl: loginUrl(),
      organizationId: created.organizationId,
      eventId: event.eventId,
    });
  } catch (error) {
    if (created) await adminRollbackClient(created).catch(() => undefined);
    return toActionError(error);
  }
}

/** Nuevo evento para una organización existente. */
export async function createClientEvent(_prev: FormState<{ eventId: string }>, formData: FormData): Promise<FormState<{ eventId: string }>> {
  if (!(await hasPlatformAccess())) return fail("FORBIDDEN", NO_ACCESS);
  const parsed = createClientEventSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  try {
    const event = await createEventFor(parsed.data.organizationId, parsed.data);
    if ("fieldError" in event) {
      const [field, message] = event.fieldError;
      return fail("VALIDATION", message, { [field]: [message] });
    }
    await logPlatformAccess("admin.create_event", { organizationId: parsed.data.organizationId, entity: "events", entityId: event.eventId });
    revalidatePath(`/admin/organizations/${parsed.data.organizationId}`);
    return ok({ eventId: event.eventId }, "Evento creado.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Activar/renovar o cancelar la suscripción de un evento. */
export async function setEventSubscription(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await hasPlatformAccess())) return fail("FORBIDDEN", NO_ACCESS);
  const parsed = subscriptionSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  try {
    const supabase = await createSupabaseServerClient();
    const { data: event, error } = await supabase.from("events").select("id, organization_id, timezone").eq("id", parsed.data.eventId).maybeSingle();
    if (error) return toActionError(error);
    if (!event) return fail("NOT_FOUND", "No encontramos ese evento.");
    const activate = parsed.data.intent === "activate";
    const { data, error: rpcError } = await supabase.rpc("admin_set_event_subscription", {
      p_event_id: event.id,
      p_active: activate,
      ...(activate ? { p_until: endOfDayInZone(parsed.data.until!, event.timezone) } : {}),
      p_reference: parsed.data.reference,
      p_notes: parsed.data.notes,
    });
    if (rpcError) {
      if (rpcError.message === "INVALID_SUBSCRIPTION_DATE") return fail("VALIDATION", "La vigencia debe ser futura.", { until: ["Elige una fecha futura."] });
      return toActionError(rpcError);
    }
    revalidatePath(`/admin/organizations/${event.organization_id}`);
    const action = z.object({ action: z.string() }).safeParse(data);
    const messages: Record<string, string> = { activated: "Suscripción activada.", renewed: "Suscripción renovada.", cancelled: "Suscripción cancelada." };
    return ok(undefined, messages[action.success ? action.data.action : ""] ?? "Suscripción actualizada.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Contraseña temporal nueva para un usuario (p. ej. la olvidó). Se muestra una sola vez. */
export async function resetClientPassword(input: unknown): Promise<ActionResult<{ password: string; email: string; loginUrl: string }>> {
  if (!(await hasPlatformAccess())) return fail("FORBIDDEN", NO_ACCESS);
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Usuario no válido.");
  try {
    const supabase = await createSupabaseServerClient();
    const { data: profile, error } = await supabase.from("profiles").select("id, email").eq("id", parsed.data.userId).maybeSingle();
    if (error) return toActionError(error);
    if (!profile) return fail("NOT_FOUND", "No encontramos ese usuario.");
    const { data: role } = await supabase.rpc("admin_search_users", { p_query: profile.email, p_limit: 1 });
    if (role?.[0]?.is_admin) return fail("FORBIDDEN", "Las contraseñas de superadministradores no se cambian desde el panel.");

    const password = generateTemporaryPassword();
    await adminSetTemporaryPassword(profile.id, password);
    await logPlatformAccess("admin.reset_password", { entity: "users", entityId: profile.id });
    return ok({ password, email: profile.email, loginUrl: loginUrl() });
  } catch (error) {
    return toActionError(error);
  }
}
