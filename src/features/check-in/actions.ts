"use server";

import { z } from "zod";
import { canEditEvent, type EventAccess, getEventAccess } from "@/features/events/data/queries";
import { type ActionResult, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDoorGroups } from "./data";
import { type DoorGroup } from "./domain/door";
import { parseScannedCode } from "./domain/pass";

/**
 * Registro de entrada (MP+4, ADR-039). Solo owner y editor con sesión (MP-05).
 * Cada acción devuelve el grupo recién leído: puede haber otro escáner en uso.
 */
const NOT_PASS = "Este código no es un pase de este evento. Busca al grupo por nombre.";

async function editable(organizationId: string, eventId: string): Promise<EventAccess | null> {
  const access = await getEventAccess(organizationId, eventId);
  return access && canEditEvent(access) ? access : null;
}

async function freshGroup(access: EventAccess, groupId: string, message?: string): Promise<ActionResult<DoorGroup>> {
  const [group] = await getDoorGroups(access, groupId);
  return group ? ok(group, message) : fail("NOT_FOUND", "No encontramos ese grupo.");
}

const scanSchema = z.object({ eventId: z.uuid(), code: z.string().max(500) });

export async function scanPass(organizationId: string, input: unknown): Promise<ActionResult<DoorGroup>> {
  const parsed = scanSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", NOT_PASS);
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", "No tienes permiso para registrar entradas.");
    const code = parseScannedCode(parsed.data.code);
    if (code.kind === "invitation") {
      return fail("VALIDATION", "Ese es el QR de la invitación, no el pase. El pase aparece en su enlace después de confirmar. También puedes buscar al grupo por nombre.");
    }
    if (code.kind === "unknown") return fail("VALIDATION", NOT_PASS);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("guest_groups")
      .select("id")
      .eq("pass_token", code.token)
      .eq("event_id", access.event.id)
      .maybeSingle();
    if (error) return toActionError(error);
    if (!data) return fail("NOT_FOUND", "Este pase no es válido para este evento. Puede ser de otro evento o haber cambiado. Busca al grupo por nombre.");
    return await freshGroup(access, data.id);
  } catch (error) {
    return toActionError(error);
  }
}

const groupSchema = z.object({ eventId: z.uuid(), groupId: z.uuid() });

/** Grupo elegido en la búsqueda. */
export async function openDoorGroup(organizationId: string, input: unknown): Promise<ActionResult<DoorGroup>> {
  const parsed = groupSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Grupo no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", "No tienes permiso para registrar entradas.");
    return await freshGroup(access, parsed.data.groupId);
  } catch (error) {
    return toActionError(error);
  }
}

const registerSchema = groupSchema.extend({
  people: z.number().int().min(1).max(20),
  method: z.enum(["qr", "manual"]),
  submissionId: z.uuid(),
});

export async function registerCheckIn(organizationId: string, input: unknown): Promise<ActionResult<DoorGroup>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Indica cuántas personas entran.");
  const { eventId, groupId, people, method, submissionId } = parsed.data;
  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", "No tienes permiso para registrar entradas.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("register_check_in", {
      p_event_id: access.event.id,
      p_group_id: groupId,
      p_people: people,
      p_method: method,
      p_submission: submissionId,
    });
    if (error) return toActionError(error);
    return await freshGroup(access, groupId, people === 1 ? "Entró 1 persona." : `Entraron ${people} personas.`);
  } catch (error) {
    return toActionError(error);
  }
}

const voidSchema = groupSchema.extend({ checkInId: z.uuid() });

export async function undoCheckIn(organizationId: string, input: unknown): Promise<ActionResult<DoorGroup>> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Registro no válido.");
  const { eventId, groupId, checkInId } = parsed.data;
  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", "No tienes permiso para registrar entradas.");
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.from("check_ins").select("id").eq("id", checkInId).eq("group_id", groupId).eq("event_id", access.event.id).maybeSingle();
    if (!data) return fail("NOT_FOUND", "No encontramos ese registro.");
    const { error } = await supabase.rpc("void_check_in", { p_check_in_id: data.id });
    if (error) return toActionError(error);
    return await freshGroup(access, groupId, "Registro deshecho.");
  } catch (error) {
    return toActionError(error);
  }
}
