"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canEditEvent, type EventAccess, getEventAccess } from "@/features/events/data/queries";
import { type ActionResult, type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rsvpPayloadSchema } from "@/features/public-invitation/rsvp-schema";
import { getImportContext } from "./data";
import { CSV_MAX_BYTES, decodeUtf8, type ImportPreview, parseGuestCsv } from "./domain/csv";
import {
  createGroupSchema,
  groupRefSchema,
  guestFormSchema,
  guestRefSchema,
  moveGuestSchema,
  setPrimarySchema,
  updateGroupSchema,
} from "./schemas";

/**
 * Acciones de invitados (F-09, F-10). En todas:
 * - `organizationId` llega ligado desde el servidor; el evento se busca junto con
 *   esa organización (getEventAccess) y solo owner/editor con evento no archivado.
 * - Toda consulta filtra además por `event_id` del evento verificado: un id de
 *   grupo o invitado de otro evento/organización no se encuentra.
 * - RLS, privilegios por columna y triggers (capacidad, duplicados) lo repiten
 *   en la base.
 */

const NO_PERMISSION = "No tienes permiso para editar los invitados de este evento.";

async function editable(organizationId: string, eventId: unknown): Promise<EventAccess | null> {
  if (typeof eventId !== "string") return null;
  const access = await getEventAccess(organizationId, eventId);
  return access && canEditEvent(access) ? access : null;
}

function guestsPath(access: EventAccess) {
  return `/app/${access.organization.id}/events/${access.event.id}/guests`;
}

function revalidateGuests(access: EventAccess) {
  revalidatePath(`/app/${access.organization.id}/events/${access.event.id}`, "layout");
}

function validation(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

const formObject = (formData: FormData) => Object.fromEntries(formData.entries());

/**
 * set_primary_guest acepta null (quitar el principal), pero los tipos generados
 * por Supabase no marcan los argumentos SQL como anulables.
 */
const primaryArg = (guestId: string | null) => guestId as string;

// ---------------------------------------------------------------------------
// Grupos
// ---------------------------------------------------------------------------
export async function createGroup(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = createGroupSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  const access = await editable(organizationId, parsed.data.eventId).catch(() => null);
  if (!access) return fail("FORBIDDEN", NO_PERMISSION);

  const { name, passes, phone, label, notes, guests } = parsed.data;
  const supabase = await createSupabaseServerClient();
  let groupId: string;
  try {
    const { data, error } = await supabase
      .from("guest_groups")
      .insert({ event_id: access.event.id, name, passes, phone_e164: phone, label: label || null, internal_notes: notes || null })
      .select("id")
      .single();
    if (error) return toActionError(error);
    groupId = data.id;

    if (guests.length) {
      const insert = await supabase.from("guests").insert(
        guests.map((fullName, index) => ({ group_id: groupId, event_id: access.event.id, full_name: fullName, sort_order: index })),
      );
      if (insert.error) {
        // Sin transacción entre las dos inserciones: se revierte el grupo.
        await supabase.from("guest_groups").delete().eq("id", groupId).eq("event_id", access.event.id);
        return toActionError(insert.error);
      }
    }
  } catch (error) {
    return toActionError(error);
  }
  revalidateGuests(access);
  redirect(`${guestsPath(access)}/${groupId}`);
}

export async function updateGroup(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updateGroupSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const { groupId, name, passes, phone, label, notes } = parsed.data;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("guest_groups")
      .update({ name, passes, phone_e164: phone, label: label || null, internal_notes: notes || null })
      .eq("id", groupId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos ese grupo.");
    revalidateGuests(access);
    return ok(undefined, "Grupo actualizado.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteGroup(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = groupRefSchema.safeParse(formObject(formData));
  if (!parsed.success) return fail("VALIDATION", "Grupo no válido.");
  const access = await editable(organizationId, parsed.data.eventId).catch(() => null);
  if (!access) return fail("FORBIDDEN", NO_PERMISSION);
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("guest_groups")
      .delete()
      .eq("id", parsed.data.groupId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos ese grupo.");
  } catch (error) {
    return toActionError(error);
  }
  revalidateGuests(access);
  redirect(guestsPath(access));
}

/** Nuevo enlace personalizado; el anterior deja de funcionar (RN-43). */
export async function regenerateGroupLink(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = groupRefSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Grupo no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const owned = await supabase.from("guest_groups").select("id").eq("id", parsed.data.groupId).eq("event_id", access.event.id).maybeSingle();
    if (owned.error) return toActionError(owned.error);
    if (!owned.data) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const { error } = await supabase.rpc("regenerate_group_token", { p_group_id: parsed.data.groupId });
    if (error) return toActionError(error);
    revalidateGuests(access);
    return ok(undefined, "Enlace regenerado. El anterior ya no funciona.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Invitados
// ---------------------------------------------------------------------------
async function groupOfEvent(access: EventAccess, groupId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("guest_groups").select("id").eq("id", groupId).eq("event_id", access.event.id).maybeSingle();
  if (error) throw error;
  return data;
}

/** Agrega (sin guestId) o corrige (con guestId) un invitado nominal. */
export async function saveGuest(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = guestFormSchema.safeParse(formObject(formData));
  if (!parsed.success) return validation(parsed.error);
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const { groupId, guestId, fullName, isChild, isPrimary } = parsed.data;
    if (!(await groupOfEvent(access, groupId))) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const supabase = await createSupabaseServerClient();

    let id = guestId;
    let wasPrimary = false;
    if (guestId) {
      const { data, error } = await supabase
        .from("guests")
        .update({ full_name: fullName, is_child: isChild })
        .eq("id", guestId)
        .eq("group_id", groupId)
        .eq("event_id", access.event.id)
        .select("id, is_primary");
      if (error) return toActionError(error);
      if (!data[0]) return fail("NOT_FOUND", "No encontramos ese invitado.");
      wasPrimary = data[0].is_primary;
    } else {
      const { data: last } = await supabase
        .from("guests")
        .select("sort_order")
        .eq("group_id", groupId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { data, error } = await supabase
        .from("guests")
        .insert({ group_id: groupId, event_id: access.event.id, full_name: fullName, is_child: isChild, sort_order: Math.min((last?.sort_order ?? -1) + 1, 32767) })
        .select("id")
        .single();
      if (error) return toActionError(error);
      id = data.id;
    }

    if (isPrimary !== wasPrimary) {
      const { error } = await supabase.rpc("set_primary_guest", { p_group_id: groupId, p_guest_id: primaryArg(isPrimary ? id! : null) });
      if (error) return toActionError(error);
    }
    revalidateGuests(access);
    return ok(undefined, guestId ? "Invitado actualizado." : "Invitado agregado.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteGuest(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = guestRefSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Invitado no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("guests")
      .delete()
      .eq("id", parsed.data.guestId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos ese invitado.");
    revalidateGuests(access);
    return ok(undefined, "Invitado eliminado.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Marca (o quita con guestId = null) el invitado principal, opcional (máximo uno). */
export async function setPrimaryGuest(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = setPrimarySchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Invitado no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (!(await groupOfEvent(access, parsed.data.groupId))) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_primary_guest", { p_group_id: parsed.data.groupId, p_guest_id: primaryArg(parsed.data.guestId) });
    if (error) return toActionError(error);
    revalidateGuests(access);
    return ok(undefined, parsed.data.guestId ? "Invitado principal actualizado." : "El grupo ya no tiene invitado principal.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Corrección: mover un invitado a otro grupo del mismo evento (conserva su respuesta). */
export async function moveGuest(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = moveGuestSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Elige el grupo destino.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (!(await groupOfEvent(access, parsed.data.targetGroupId))) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("move_guest", { p_guest_id: parsed.data.guestId, p_target_group_id: parsed.data.targetGroupId });
    if (error) return toActionError(error);
    revalidateGuests(access);
    return ok(undefined, "Invitado movido.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Importación CSV (RN-40): vista previa y confirmación con la misma validación
// ---------------------------------------------------------------------------
async function readCsv(formData: FormData): Promise<{ text: string } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elige un archivo CSV." };
  if (file.size > CSV_MAX_BYTES) return { error: "El archivo supera 1 MB." };
  if (!/\.csv$/i.test(file.name)) return { error: "El archivo debe ser .csv. En Excel: Guardar como → CSV UTF-8." };
  const text = decodeUtf8(new Uint8Array(await file.arrayBuffer()));
  if (text === null) return { error: "El archivo no está en UTF-8. En Excel: Guardar como → “CSV UTF-8 (delimitado por comas)”." };
  return { text };
}

async function analyze(organizationId: string, formData: FormData): Promise<ActionResult<{ access: EventAccess; preview: ImportPreview }>> {
  const access = await editable(organizationId, formData.get("eventId"));
  if (!access) return fail("FORBIDDEN", NO_PERMISSION);
  const csv = await readCsv(formData);
  if ("error" in csv) return fail("VALIDATION", csv.error, { file: [csv.error] });
  const preview = parseGuestCsv(csv.text, await getImportContext(access));
  return ok({ access, preview });
}

export async function previewGuestImport(organizationId: string, _prev: FormState<ImportPreview>, formData: FormData): Promise<FormState<ImportPreview>> {
  try {
    const result = await analyze(organizationId, formData);
    if (!result.ok) return result;
    return ok(result.data.preview);
  } catch (error) {
    return toActionError(error);
  }
}

export async function commitGuestImport(
  organizationId: string,
  _prev: FormState<{ groups: number; guests: number }>,
  formData: FormData,
): Promise<FormState<{ groups: number; guests: number }>> {
  try {
    const result = await analyze(organizationId, formData);
    if (!result.ok) return result;
    const { access, preview } = result.data;
    if (preview.errors.length) return fail("VALIDATION", "El archivo tiene errores. Revisa la vista previa.");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("import_guest_groups", {
      p_event_id: access.event.id,
      p_groups: preview.groups.map(({ name, passes, phone, label, guests }) => ({ name, passes, phone, label, guests })),
    });
    if (error) return toActionError(error);
    const summary = z.object({ groups: z.number(), guests: z.number() }).parse(data);
    revalidateGuests(access);
    return ok(summary, `Se crearon ${summary.groups} grupos y ${summary.guests} invitados.`);
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Confirmación manual del organizador (RN-52): mismas reglas e historial que
// el invitado (origen "organizador"), también después de la fecha límite.
// ---------------------------------------------------------------------------
const organizerRsvpSchema = rsvpPayloadSchema.extend({ eventId: z.uuid(), groupId: z.uuid() });

export async function recordGroupRsvp(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = organizerRsvpSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Revisa la respuesta.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (!(await groupOfEvent(access, parsed.data.groupId))) return fail("NOT_FOUND", "No encontramos ese grupo.");
    const { responses, companions, message } = parsed.data;
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_group_rsvp", {
      p_group_id: parsed.data.groupId,
      p_payload: { responses, companions, message } as never,
    });
    if (error) return toActionError(error);
    revalidateGuests(access);
    return ok(undefined, "Respuesta registrada.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Envío (RN-68): marca manual o al pulsar WhatsApp; sin garantía de entrega.
// ---------------------------------------------------------------------------
const markSentSchema = z.object({ eventId: z.uuid(), groupId: z.uuid(), sent: z.boolean() });

export async function markGroupSent(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = markSentSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Grupo no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("guest_groups")
      .update({ sent_at: parsed.data.sent ? new Date().toISOString() : null })
      .eq("id", parsed.data.groupId)
      .eq("event_id", access.event.id)
      .select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos ese grupo.");
    revalidateGuests(access);
    return ok(undefined, parsed.data.sent ? "Marcado como enviado." : "Marcado como no enviado.");
  } catch (error) {
    return toActionError(error);
  }
}
