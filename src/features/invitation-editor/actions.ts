"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { canEditEvent, type EventAccess, getEventAccess } from "@/features/events/data/queries";
import { joinLocal } from "@/features/events/domain/datetime";
import { parseMissingRequirements, REQUIREMENT_LABELS } from "@/features/events/domain/status";
import { type ActionResult, type FormState, fail, ok } from "@/lib/errors/action-result";
import { toActionError } from "@/lib/errors/to-action-error";
import { sameAspect, verifyVariant } from "@/lib/media/image-file";
import { MEDIA_BUCKET, mediaObjectPaths } from "@/lib/media/storage-paths";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { defaultTemplateFor, getTemplate, sectionMediaLimits, templatesFor } from "@/templates/registry";
import { isSectionType, parseSectionConfig } from "@/templates/schema/sections";
import {
  bankAccountSchema,
  deleteItemSchema,
  giftRegistrySchema,
  lodgingSchema,
  mediaIdSchema,
  peopleOrderSchema,
  personSchema,
  registerMediaSchema,
  saveDraftSchema,
  scheduleItemSchema,
  setCoverSchema,
  setGallerySchema,
  setSectionMediaSchema,
  setTemplateSchema,
  updateAltSchema,
  validateSectionOrder,
} from "./schemas";

/**
 * Acciones del editor (ADR-029). En todas:
 * - `organizationId` llega ligado desde el servidor y el evento se busca junto con
 *   esa organización (getEventAccess); solo owner/editor y evento no archivado.
 * - RLS y los privilegios de columna lo vuelven a garantizar en la base.
 * - Todo lo que se guarda es BORRADOR: la invitación pública solo cambia al publicar.
 */

const NO_PERMISSION = "No tienes permiso para editar este evento.";
const STALE_VERSION =
  "Alguien más actualizó este evento mientras editabas. Recarga para ver la última versión (perderás los cambios sin guardar).";

async function editable(organizationId: string, eventId: string): Promise<EventAccess | null> {
  const access = await getEventAccess(organizationId, eventId);
  return access && canEditEvent(access) ? access : null;
}

function revalidateEditor(organizationId: string, eventId: string) {
  revalidatePath(`/app/${organizationId}/events/${eventId}`, "layout");
  revalidatePath(`/preview/${organizationId}/${eventId}`);
}

function validation(error: z.ZodError) {
  return fail("VALIDATION", "Revisa los campos marcados.", z.flattenError(error).fieldErrors);
}

// ---------------------------------------------------------------------------
// Guardar borrador (tema + secciones), atómico y con control de versión
// ---------------------------------------------------------------------------
export async function saveInvitationDraft(
  organizationId: string,
  input: unknown,
): Promise<ActionResult<{ version: number; sectionErrors?: Record<string, string> }>> {
  const parsed = saveDraftSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Los datos del editor no son válidos.");
  const { eventId, version, theme, sections } = parsed.data;

  const orderError = validateSectionOrder(sections);
  if (orderError) return fail("VALIDATION", orderError);

  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);

    // Tipos REALES de las secciones (no se confía en el tipo enviado por el navegador).
    const supabase = await createSupabaseServerClient();
    const { data: rows, error: rowsError } = await supabase
      .from("event_sections")
      .select("id, type")
      .eq("event_id", access.event.id);
    if (rowsError) return toActionError(rowsError);
    const realTypes = new Map(rows.map((row) => [row.id, row.type]));
    if (realTypes.size !== sections.length) return fail("VALIDATION", "Faltan secciones por guardar.");

    const sectionErrors: Record<string, string> = {};
    const normalized = sections.map((section) => {
      const realType = realTypes.get(section.id);
      if (!realType || !isSectionType(realType)) {
        sectionErrors[section.id] = "Sección desconocida.";
        return null;
      }
      const result = parseSectionConfig(realType, 1, section.config);
      if (!result.ok) {
        sectionErrors[section.id] = result.reason;
        return null;
      }
      return {
        id: section.id,
        isVisible: section.isVisible,
        sortOrder: section.sortOrder,
        schemaVersion: result.version,
        config: result.config,
      };
    });
    if (Object.keys(sectionErrors).length > 0) {
      return {
        ok: false,
        error: { code: "VALIDATION", message: "Hay secciones con datos no válidos.", fieldErrors: Object.fromEntries(Object.entries(sectionErrors).map(([k, v]) => [k, [v]])) },
      };
    }

    const { data: newVersion, error } = await supabase.rpc("save_invitation_draft", {
      p_event_id: access.event.id,
      p_expected_version: version,
      p_theme: theme,
      p_sections: normalized,
    });
    if (error) {
      if (error.message === "VERSION_CONFLICT") {
        return fail("CONFLICT", STALE_VERSION);
      }
      return toActionError(error);
    }
    revalidateEditor(organizationId, access.event.id);
    return ok({ version: newVersion }, "Cambios guardados en el borrador.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Cambia el estilo desde el editor. Es parte del borrador: se ve al publicar. */
export async function setInvitationTemplate(organizationId: string, input: unknown): Promise<ActionResult<{ version: number }>> {
  const parsed = setTemplateSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Estilo no válido.");
  const { eventId, version, templateId } = parsed.data;
  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    if (!templatesFor(access.event.type).some((template) => template.id === templateId)) {
      return fail("VALIDATION", "Ese estilo no está disponible para este tipo de evento.");
    }
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({ template_id: templateId })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id)
      .eq("version", version)
      .select("version")
      .maybeSingle();
    if (error) return toActionError(error);
    if (!data) return fail("CONFLICT", STALE_VERSION);
    revalidateEditor(organizationId, access.event.id);
    return ok({ version: data.version }, "Estilo actualizado.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Publicar (primera vez) o publicar cambios
// ---------------------------------------------------------------------------
export async function publishInvitation(
  organizationId: string,
  eventId: string,
): Promise<ActionResult<{ publishedAt: string }>> {
  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("publish_invitation", { p_event_id: access.event.id });
    if (error) {
      if (error.message === "PUBLISH_REQUIREMENTS") {
        const missing = parseMissingRequirements(error.details);
        return fail("CONFLICT", `Aún falta: ${missing.map((item) => REQUIREMENT_LABELS[item].toLowerCase()).join("; ")}.`);
      }
      return toActionError(error);
    }
    revalidateEditor(organizationId, access.event.id);
    revalidatePath(`/e/${access.event.slug}`);
    return ok({ publishedAt: data }, "¡Listo! Tus invitados ya ven la versión publicada.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Imágenes
// ---------------------------------------------------------------------------
/**
 * Registra una imagen ya subida por el navegador a Storage (ADR-011, ADR-030).
 * Las rutas las calcula el servidor. Verifica con los bytes reales (no con el
 * nombre ni el tipo declarado): formato, tamaño ≤ 2 MB, dimensiones (1600/800)
 * y que ambas variantes sean la misma imagen. Si algo falla, borra lo subido.
 */
export async function registerMedia(organizationId: string, input: unknown): Promise<ActionResult<{ mediaId: string }>> {
  const parsed = registerMediaSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Imagen no válida.");
  const { eventId, mediaId, format, alt } = parsed.data;

  const access = await editable(organizationId, eventId).catch(() => null);
  if (!access) return fail("FORBIDDEN", NO_PERMISSION);
  const supabase = await createSupabaseServerClient();
  const storage = supabase.storage.from(MEDIA_BUCKET);
  const paths = mediaObjectPaths(access.organization.id, access.event.id, mediaId, format);
  const cleanup = () => storage.remove([paths.large, paths.small]);
  const invalid = async () => {
    await cleanup();
    return fail("VALIDATION", "El archivo no es una imagen válida o supera 2 MB. Intenta con otra foto.");
  };

  try {
    const variants = [];
    for (const [path, maxSide] of [[paths.large, 1600], [paths.small, 800]] as const) {
      const { data, error } = await storage.download(path);
      if (error || !data) {
        await cleanup();
        return fail("VALIDATION", "No encontramos la imagen subida. Intenta de nuevo.");
      }
      const bytes = new Uint8Array(await data.arrayBuffer());
      const size = verifyVariant(bytes, format, maxSide);
      if (!size) return invalid();
      variants.push({ ...size, bytes: bytes.length });
    }
    const [large, small] = variants as [(typeof variants)[number], (typeof variants)[number]];
    if (!sameAspect(large, small)) return invalid();

    const { error } = await supabase.from("event_media").insert({
      id: mediaId,
      event_id: access.event.id,
      path_large: paths.large,
      path_small: paths.small,
      width: large.width,
      height: large.height,
      bytes: large.bytes + small.bytes,
      alt_text: alt || null,
    });
    if (error) {
      await cleanup();
      if (error.message === "MEDIA_QUOTA_EXCEEDED") {
        return fail("CONFLICT", "Llegaste al límite de 60 MB de fotos para este evento. Elimina alguna para subir más.");
      }
      return toActionError(error);
    }
  } catch (error) {
    await cleanup();
    return toActionError(error);
  }
  revalidateEditor(organizationId, eventId);
  return ok({ mediaId }, "Foto agregada.");
}

/** Portada (events.cover_media_id). Devuelve la nueva versión del evento. */
export async function setCoverMedia(organizationId: string, input: unknown): Promise<ActionResult<{ version: number }>> {
  const parsed = setCoverSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Imagen no válida.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({ cover_media_id: parsed.data.mediaId })
      .eq("id", access.event.id)
      .eq("organization_id", access.organization.id)
      .select("version")
      .single();
    if (error) return toActionError(error);
    revalidateEditor(organizationId, access.event.id);
    return ok({ version: data.version }, parsed.data.mediaId ? "Portada actualizada." : "Portada quitada.");
  } catch (error) {
    return toActionError(error);
  }
}

/** Galería: orden completo (las no incluidas salen de la galería). */
export async function setGallery(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = setGallerySchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Galería no válida.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const clear = await supabase.from("event_media").update({ gallery_position: null }).eq("event_id", access.event.id);
    if (clear.error) return toActionError(clear.error);
    for (const [position, mediaId] of parsed.data.mediaIds.entries()) {
      const { error } = await supabase
        .from("event_media")
        .update({ gallery_position: position })
        .eq("id", mediaId)
        .eq("event_id", access.event.id);
      if (error) return toActionError(error);
    }
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, "Galería actualizada.");
  } catch (error) {
    return toActionError(error);
  }
}

/**
 * Fotos de una sección (MP+1): lista completa y en orden de un espacio. El tipo
 * de sección se lee de la base y el límite, de la plantilla del evento.
 */
export async function setSectionMedia(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = setSectionMediaSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Fotos no válidas.");
  const { eventId, sectionId, slot, mediaIds } = parsed.data;
  try {
    const access = await editable(organizationId, eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data: section, error: sectionError } = await supabase
      .from("event_sections")
      .select("type")
      .eq("id", sectionId)
      .eq("event_id", access.event.id)
      .maybeSingle();
    if (sectionError) return toActionError(sectionError);
    if (!section || !isSectionType(section.type)) return fail("NOT_FOUND", "No encontramos esa sección.");

    const template = getTemplate(access.event.templateId) ?? defaultTemplateFor(access.event.type);
    const max = sectionMediaLimits(template, section.type)[slot] ?? 0;
    // Vaciar siempre se permite (p. ej. fotos que sobran tras cambiar de diseño).
    if (mediaIds.length > max) {
      return fail(
        "CONFLICT",
        max === 0
          ? "Esta sección no admite fotos en el diseño actual."
          : `Esta sección admite hasta ${max} ${max === 1 ? "foto" : "fotos"} en el diseño actual.`,
      );
    }

    const { error } = await supabase.rpc("set_section_media", { p_section_id: sectionId, p_slot: slot, p_media_ids: mediaIds });
    if (error) return toActionError(error);
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, "Fotos de la sección actualizadas.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateMediaAlt(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = updateAltSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Usa como máximo 150 caracteres.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("event_media")
      .update({ alt_text: parsed.data.alt || null })
      .eq("id", parsed.data.mediaId)
      .eq("event_id", access.event.id);
    if (error) return toActionError(error);
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, "Descripción guardada.");
  } catch (error) {
    return toActionError(error);
  }
}

/**
 * Elimina una foto. Si el evento ya se publicó alguna vez, los archivos se
 * conservan (la versión publicada podría usarlos) y los recoge la limpieza
 * periódica de huérfanos (docs/database/storage.md §5).
 */
export async function deleteMedia(organizationId: string, input: unknown): Promise<ActionResult<{ version: number | null }>> {
  const parsed = mediaIdSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Imagen no válida.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data: deleted, error } = await supabase
      .from("event_media")
      .delete()
      .eq("id", parsed.data.mediaId)
      .eq("event_id", access.event.id)
      .select("path_large, path_small");
    if (error) return toActionError(error);
    if (!deleted?.length) return fail("NOT_FOUND", "No encontramos esa foto.");

    const { data: publication } = await supabase
      .from("event_publications")
      .select("event_id")
      .eq("event_id", access.event.id)
      .maybeSingle();
    if (!publication) {
      // Después de responder: la fila ya no existe y Storage puede tardar. Si
      // falla, los archivos quedan huérfanos y los recoge `storage:orphans`.
      const paths = deleted.flatMap((row) => [row.path_large, row.path_small]);
      after(async () => {
        const { error: removeError } = await supabase.storage.from(MEDIA_BUCKET).remove(paths);
        if (removeError) console.error(JSON.stringify({ level: "warn", event: "media_remove_failed", message: removeError.message }));
      });
    }
    const { data: event } = await supabase.from("events").select("version").eq("id", access.event.id).single();
    revalidateEditor(organizationId, access.event.id);
    return ok({ version: event?.version ?? null }, "Foto eliminada.");
  } catch (error) {
    return toActionError(error);
  }
}

// ---------------------------------------------------------------------------
// Programa, regalos, cuentas, personas y hospedaje (listas del borrador)
// ---------------------------------------------------------------------------
type Table = "event_schedule_items" | "gift_registries" | "gift_bank_accounts" | "event_people" | "event_lodgings";

async function upsertRow(
  organizationId: string,
  eventIdValue: string,
  table: Table,
  itemId: string | undefined,
  values: Record<string, unknown>,
  messages: { created: string; updated: string },
): Promise<FormState> {
  try {
    const access = await editable(organizationId, eventIdValue);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    if (itemId) {
      const { data, error } = await supabase.from(table).update(values as never).eq("id", itemId).eq("event_id", access.event.id).select("id");
      if (error) return toActionError(error);
      if (!data.length) return fail("NOT_FOUND", "No encontramos ese elemento.");
    } else {
      const { error } = await supabase.from(table).insert({ ...values, event_id: access.event.id } as never);
      if (error) {
        if (error.message === "MAX_ROWS_EXCEEDED") return fail("CONFLICT", "Llegaste al máximo permitido para esta sección.");
        return toActionError(error);
      }
    }
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, itemId ? messages.updated : messages.created);
  } catch (error) {
    return toActionError(error);
  }
}

export async function saveScheduleItem(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = scheduleItemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validation(parsed.error);
  const { eventId, itemId, date, time, title, description, locationId } = parsed.data;
  return upsertRow(
    organizationId,
    eventId,
    "event_schedule_items",
    itemId,
    { starts_at_local: joinLocal(date, time), title, description: description ?? null, location_id: locationId ?? null },
    { created: "Actividad agregada.", updated: "Actividad actualizada." },
  );
}

export async function saveGiftRegistry(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = giftRegistrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validation(parsed.error);
  const { eventId, itemId, name, url } = parsed.data;
  return upsertRow(organizationId, eventId, "gift_registries", itemId, { name, url }, {
    created: "Mesa de regalos agregada.",
    updated: "Mesa de regalos actualizada.",
  });
}

export async function saveBankAccount(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = bankAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validation(parsed.error);
  const { eventId, itemId, holderName, bankName, clabe, accountNumber, notes } = parsed.data;
  return upsertRow(
    organizationId,
    eventId,
    "gift_bank_accounts",
    itemId,
    { holder_name: holderName, bank_name: bankName, clabe: clabe ?? null, account_number: accountNumber ?? null, notes: notes ?? null },
    { created: "Cuenta agregada.", updated: "Cuenta actualizada." },
  );
}

export async function savePerson(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = personSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validation(parsed.error);
  const { eventId, itemId, name, role, phrase, mediaId } = parsed.data;
  return upsertRow(
    organizationId,
    eventId,
    "event_people",
    itemId,
    { name, role: role ?? null, phrase: phrase ?? null, media_id: mediaId ?? null },
    { created: "Persona agregada.", updated: "Persona actualizada." },
  );
}

/** Orden completo de las personas importantes. */
export async function setPeopleOrder(organizationId: string, input: unknown): Promise<ActionResult> {
  const parsed = peopleOrderSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", "Orden no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_people_order", { p_event_id: access.event.id, p_ids: parsed.data.ids });
    if (error) {
      // Otra persona agregó o quitó a alguien mientras tanto.
      if (error.message === "INVALID_PAYLOAD") return fail("CONFLICT", "La lista cambió. Intenta de nuevo.");
      return toActionError(error);
    }
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, "Orden actualizado.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function saveLodging(organizationId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = lodgingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validation(parsed.error);
  const { eventId, itemId, name, address, phone, bookingUrl, discountCode, priceNote, distanceNote } = parsed.data;
  return upsertRow(
    organizationId,
    eventId,
    "event_lodgings",
    itemId,
    {
      name,
      address: address ?? null,
      phone: phone ?? null,
      booking_url: bookingUrl ?? null,
      discount_code: discountCode ?? null,
      price_note: priceNote ?? null,
      distance_note: distanceNote ?? null,
    },
    { created: "Hotel agregado.", updated: "Hotel actualizado." },
  );
}

async function deleteRow(organizationId: string, formData: FormData, table: Table): Promise<FormState> {
  const parsed = deleteItemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("VALIDATION", "Elemento no válido.");
  try {
    const access = await editable(organizationId, parsed.data.eventId);
    if (!access) return fail("FORBIDDEN", NO_PERMISSION);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from(table).delete().eq("id", parsed.data.itemId).eq("event_id", access.event.id).select("id");
    if (error) return toActionError(error);
    if (!data.length) return fail("NOT_FOUND", "No encontramos ese elemento.");
    revalidateEditor(organizationId, access.event.id);
    return ok(undefined, "Eliminado.");
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteScheduleItem(organizationId: string, _prev: FormState, formData: FormData) {
  return deleteRow(organizationId, formData, "event_schedule_items");
}
export async function deleteGiftRegistry(organizationId: string, _prev: FormState, formData: FormData) {
  return deleteRow(organizationId, formData, "gift_registries");
}
export async function deletePerson(organizationId: string, _prev: FormState, formData: FormData) {
  return deleteRow(organizationId, formData, "event_people");
}
export async function deleteLodging(organizationId: string, _prev: FormState, formData: FormData) {
  return deleteRow(organizationId, formData, "event_lodgings");
}
export async function deleteBankAccount(organizationId: string, _prev: FormState, formData: FormData) {
  return deleteRow(organizationId, formData, "gift_bank_accounts");
}
