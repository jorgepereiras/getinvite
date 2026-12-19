"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getOrganizationAccess, hasRole } from "@/features/organizations/data/queries";
import { type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getEventAccess, canEditEvent, type EventAccess } from "./data/queries";
import { confirmsEventName } from "./domain/confirm-name";
import { joinLocal } from "./domain/datetime";
import { slugSuggestions, SLUG_PATTERN } from "./domain/slug";
import {
  ACTION_TARGET,
  allowedActions,
  parseMissingRequirements,
  REQUIREMENT_LABELS,
} from "./domain/status";
import {
  createEventSchema,
  createLocationSchema,
  deleteEventSchema,
  deleteLocationSchema,
  selectTemplateSchema,
  statusActionSchema,
  updateEventGeneralSchema,
  updateLocationSchema,
  updateRsvpDeadlineSchema,
} from "./schemas";

/**
 * Server Actions del módulo de eventos (F-04).
 * - `organizationId` llega ligado desde el servidor (bind) y SIEMPRE se verifica
 *   contra la membresía real; nunca se toma del cuerpo del formulario.
 * - La organización de un evento no se puede cambiar: no hay privilegio de columna
 *   (UPDATE organization_id) y el trigger lo rechaza (IMMUTABLE_FIELD).
 */

const NO_PERMISSION = "No tienes permiso para realizar esta acción.";
const STALE_VERSION =
  "Alguien más actualizó este evento mientras lo editabas. Recarga la página para ver la última versión.";

function validationError(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

function revalidateEvent(organizationId: string, eventId?: string) {
  revalidatePath(`/app/${organizationId}`);
  if (eventId) revalidatePath(`/app/${organizationId}/events/${eventId}`, "layout");
}

/** Acceso de edición a un evento: miembro owner/editor y evento no archivado. */
async function editableEvent(organizationId: string, eventId: string): Promise<EventAccess | null> {
  const access = await getEventAccess(organizationId, eventId);
  return access && canEditEvent(access) ? access : null;
}

// ---------------------------------------------------------------------------
// Crear
// ---------------------------------------------------------------------------
export async function createEvent(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = createEventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  let eventId: string;
  try {
    const access = await getOrganizationAccess(organizationId);
    // ADR-032: solo el superadmin (modo soporte) crea eventos; la base lo exige también.
    if (!access?.supportMode) return fail("FORBIDDEN", "Los eventos los crea el equipo de getinvite.");

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .insert({
        organization_id: access.id, // de la membresía verificada, no del formulario
        type: parsed.data.type,
        name: parsed.data.name,
        slug: parsed.data.slug,
        timezone: parsed.data.timezone,
        starts_at_local: joinLocal(parsed.data.date, parsed.data.time),
        description: parsed.data.description ?? null,
      })
      .select("id")
      .single();
    if (error) {
      const result = toActionError(error);
      if (result.error.fieldErrors?.slug) {
        const year = Number(parsed.data.date.slice(0, 4));
        result.error.fieldErrors.slug = [
          `${result.error.message} Sugerencias: ${slugSuggestions(parsed.data.slug, year).slice(0, 3).join(", ")}`,
        ];
      }
      return result;
    }
    eventId = data.id;
  } catch (error) {
    return toActionError(error);
  }

  revalidateEvent(organizationId);
  redirect(`/app/${organizationId}/events/${eventId}/template?onboarding=1`);
}

/** Disponibilidad del slug (único en toda la plataforma) con sugerencias. */
export async function checkSlugAvailability(
  slug: string,
): Promise<{ status: "available" | "taken" | "invalid"; suggestions: string[] }> {
  const normalized = slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(normalized)) return { status: "invalid", suggestions: [] };
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("is_slug_available", { p_slug: normalized });
    if (error) throw error;
    if (data) return { status: "available", suggestions: [] };
    const candidates = slugSuggestions(normalized, new Date().getFullYear());
    const checks = await Promise.all(
      candidates.map(async (candidate) => {
        const { data: free } = await supabase.rpc("is_slug_available", { p_slug: candidate });
        return free ? candidate : null;
      }),
    );
    return { status: "taken", suggestions: checks.filter((value): value is string => Boolean(value)).slice(0, 3) };
  } catch {
    // Sin red o sin sesión: no bloquear el formulario; la base valida al guardar.
    return { status: "available", suggestions: [] };
  }
}

// ---------------------------------------------------------------------------
// Editar
// ---------------------------------------------------------------------------
export async function updateEventGeneral(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updateEventGeneralSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  const input = parsed.data;

  try {
    const access = await editableEvent(organizationId, input.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (input.slug && input.slug !== access.event.slug && access.event.publishedAt) {
      return fail("CONFLICT", "El enlace no puede cambiar después de publicar.", {
        slug: ["El enlace no puede cambiar después de publicar."],
      });
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({
        name: input.name,
        description: input.description ?? null,
        timezone: input.timezone,
        starts_at_local: joinLocal(input.date, input.time),
        ...(input.slug && !access.event.publishedAt ? { slug: input.slug } : {}),
      })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id)
      .eq("version", input.version)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("CONFLICT", STALE_VERSION);
  } catch (error) {
    return toActionError(error);
  }

  revalidateEvent(organizationId, input.eventId);
  return ok(undefined, "Los datos del evento se guardaron.");
}

export async function updateRsvpDeadline(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const eventId = String(formData.get("eventId") ?? "");
    const access = await editableEvent(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);

    // La hora de inicio se toma de la base, no del formulario.
    const parsed = updateRsvpDeadlineSchema.safeParse({
      ...Object.fromEntries(formData),
      eventStartsAtLocal: access.event.startsAtLocal,
    });
    if (!parsed.success) return validationError(parsed.error);
    const { deadlineDate, deadlineTime, version, askMessage, askDietary, openRsvp, openRsvpMax } = parsed.data;

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({
        rsvp_deadline_local: deadlineDate && deadlineTime ? joinLocal(deadlineDate, deadlineTime) : null,
        rsvp_ask_message: askMessage,
        rsvp_ask_dietary: askDietary,
        open_rsvp_enabled: openRsvp,
        open_rsvp_max_attendees: openRsvpMax,
      })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id)
      .eq("version", version)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("CONFLICT", STALE_VERSION);
    revalidateEvent(organizationId, access.event.id);
  } catch (error) {
    return toActionError(error);
  }
  return ok(undefined, "Confirmaciones guardadas.");
}

// ---------------------------------------------------------------------------
// Estado: publicar, pausar, reanudar, archivar
// ---------------------------------------------------------------------------
export async function changeEventStatus(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = statusActionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Acción no válida.");
  const { eventId, version, action } = parsed.data;

  try {
    const access = await editableEvent(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (action === "archive" && !hasRole(access.organization, ["owner"])) {
      return fail("FORBIDDEN", "Solo el propietario puede archivar el evento.");
    }
    if (!allowedActions(access.event.status).includes(action)) {
      return fail("CONFLICT", "Esa acción no está disponible en el estado actual del evento.");
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({ status: ACTION_TARGET[action] })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id)
      .eq("version", version)
      .select("id");
    if (error) {
      if (error.message === "PUBLISH_REQUIREMENTS") {
        const missing = parseMissingRequirements(error.details);
        return fail(
          "CONFLICT",
          `Aún falta: ${missing.map((item) => REQUIREMENT_LABELS[item].toLowerCase()).join("; ")}.`,
        );
      }
      return toActionError(error);
    }
    if (!data.length) return fail("CONFLICT", STALE_VERSION);
  } catch (error) {
    return toActionError(error);
  }

  revalidateEvent(organizationId, eventId);
  const messages = {
    publish: "¡Tu invitación está publicada!",
    pause: "El evento está en pausa: tus invitados no pueden ver la invitación.",
    resume: "La invitación vuelve a estar disponible.",
    archive: "El evento se archivó.",
  } as const;
  return ok(undefined, messages[action]);
}

// ---------------------------------------------------------------------------
// Eliminar (S-09, RN-16)
// ---------------------------------------------------------------------------
/**
 * Eliminación lógica: la invitación deja de existir de inmediato y los datos se
 * borran a los 30 días (`npm run events:purge`). Admite eventos archivados, por
 * eso no usa `editableEvent`. La base vuelve a exigir el rol owner.
 */
export async function deleteEvent(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = deleteEventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);

  try {
    const access = await getEventAccess(organizationId, parsed.data.eventId);
    if (!access) return fail("NOT_FOUND", "No encontramos ese evento.");
    if (!hasRole(access.organization, ["owner"])) {
      return fail("FORBIDDEN", "Solo el propietario puede eliminar el evento.");
    }
    if (!confirmsEventName(parsed.data.confirmName, access.event.name)) {
      return fail("VALIDATION", "El nombre no coincide.", {
        confirmName: ["El nombre no coincide con el del evento."],
      });
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("soft_delete_event", { p_event_id: access.event.id });
    if (error) return toActionError(error);
  } catch (error) {
    return toActionError(error);
  }

  revalidateEvent(organizationId);
  redirect(`/app/${organizationId}?event=deleted`);
}

// ---------------------------------------------------------------------------
// Diseño (plantilla)
// ---------------------------------------------------------------------------
export async function selectTemplate(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = selectTemplateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  const { eventId, templateId, next } = parsed.data;

  try {
    const access = await editableEvent(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("events")
      .update({ template_id: templateId })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id);
    if (error) return toActionError(error);
  } catch (error) {
    return toActionError(error);
  }

  revalidateEvent(organizationId, eventId);
  redirect(`/app/${organizationId}/events/${eventId}${next === "editor" ? "/editor" : ""}`);
}

// ---------------------------------------------------------------------------
// Ubicaciones
// ---------------------------------------------------------------------------
function locationValues(data: z.infer<typeof createLocationSchema>) {
  return {
    name: data.name,
    address: data.address,
    maps_url: data.mapsUrl ?? null,
    waze_url: data.wazeUrl ?? null,
    directions: data.directions ?? null,
    kind: data.kind ?? null,
    media_id: data.mediaId ?? null,
  };
}

export async function createLocation(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = createLocationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  try {
    const access = await editableEvent(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { count } = await supabase
      .from("event_locations")
      .select("id", { count: "exact", head: true })
      .eq("event_id", access.event.id);
    const { error } = await supabase
      .from("event_locations")
      .insert({ event_id: access.event.id, sort_order: count ?? 0, ...locationValues(parsed.data) });
    if (error) {
      if (error.message === "MAX_ROWS_EXCEEDED") return fail("CONFLICT", "Puedes agregar hasta 5 ubicaciones.");
      return toActionError(error);
    }
  } catch (error) {
    return toActionError(error);
  }
  revalidateEvent(organizationId, parsed.data.eventId);
  return ok(undefined, "Ubicación agregada.");
}

export async function updateLocation(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updateLocationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  try {
    const access = await editableEvent(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("event_locations")
      .update(locationValues(parsed.data))
      .eq("id", parsed.data.locationId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos esa ubicación.");
  } catch (error) {
    return toActionError(error);
  }
  revalidateEvent(organizationId, parsed.data.eventId);
  return ok(undefined, "Ubicación actualizada.");
}

export async function deleteLocation(
  organizationId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = deleteLocationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Ubicación no válida.");
  try {
    const access = await editableEvent(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (access.event.status === "published" || access.event.status === "paused") {
      const supabase = await createSupabaseServerClient();
      const { count } = await supabase
        .from("event_locations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", access.event.id);
      if ((count ?? 0) <= 1) {
        return fail("CONFLICT", "Un evento publicado necesita al menos una ubicación.");
      }
    }
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("event_locations")
      .delete()
      .eq("id", parsed.data.locationId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos esa ubicación.");
  } catch (error) {
    return toActionError(error);
  }
  revalidateEvent(organizationId, parsed.data.eventId);
  return ok(undefined, "Ubicación eliminada.");
}
