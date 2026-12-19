import { z } from "zod";
import { MEDIA_SLOTS } from "@/templates/schema/media";
import { SECTION_TYPES } from "@/templates/schema/sections";
import { themeConfigSchema } from "@/templates/schema/theme";
import { isValidClabe } from "./domain/clabe";

/**
 * Entradas del editor (ADR-029). El servidor NO confía en el tipo de sección que
 * envía el navegador: valida cada configuración contra el tipo real guardado.
 */

const eventId = z.uuid();

export const draftSectionSchema = z.object({
  id: z.uuid(),
  type: z.enum(SECTION_TYPES),
  isVisible: z.boolean(),
  sortOrder: z.number().int().min(0).max(12),
  config: z.unknown(),
});
export type DraftSection = z.infer<typeof draftSectionSchema>;

export const saveDraftSchema = z.object({
  eventId,
  version: z.number().int().positive(),
  theme: themeConfigSchema,
  sections: z.array(draftSectionSchema).min(1).max(13),
});
export type SaveDraftInput = z.infer<typeof saveDraftSchema>;

/** Estilo (plantilla) de la invitación; la versión evita pisar cambios de otra persona. */
export const setTemplateSchema = z.object({
  eventId,
  version: z.number().int().positive(),
  templateId: z.enum(["romantic", "elegant", "celebration"]),
});

/** Reglas de orden: portada 0 y cierre 12 (visibles); el resto 1..11 sin repetir. */
export function validateSectionOrder(sections: DraftSection[]): string | null {
  const orders = new Set<number>();
  for (const section of sections) {
    if (orders.has(section.sortOrder)) return "Hay dos secciones en la misma posición.";
    orders.add(section.sortOrder);
    if (section.type === "hero" && (section.sortOrder !== 0 || !section.isVisible)) {
      return "La portada debe ser la primera y estar visible.";
    }
    if (section.type === "footer" && (section.sortOrder !== 12 || !section.isVisible)) {
      return "El cierre debe ser el último y estar visible.";
    }
    if (section.type !== "hero" && section.type !== "footer" && (section.sortOrder < 1 || section.sortOrder > 11)) {
      return "Orden de secciones no válido.";
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Imágenes (F-08, D-05)
// ---------------------------------------------------------------------------
export const registerMediaSchema = z.object({
  eventId,
  mediaId: z.uuid(),
  format: z.enum(["webp", "jpeg"]),
  alt: z.string().trim().max(150).optional(),
});

export const mediaIdSchema = z.object({ eventId, mediaId: z.uuid() });
export const setCoverSchema = z.object({ eventId, mediaId: z.uuid().nullable() });
export const setGallerySchema = z.object({ eventId, mediaIds: z.array(z.uuid()).max(20) });
/** Lista completa de un espacio de la sección; el límite real lo da la plantilla del evento. */
export const setSectionMediaSchema = z.object({
  eventId,
  sectionId: z.uuid(),
  slot: z.enum(MEDIA_SLOTS),
  mediaIds: z
    .array(z.uuid())
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, { error: "Hay fotos repetidas." }),
});
export const updateAltSchema = z.object({ eventId, mediaId: z.uuid(), alt: z.string().trim().max(150) });

// ---------------------------------------------------------------------------
// Programa, mesas de regalos y cuentas bancarias
// ---------------------------------------------------------------------------
const text = (min: number, max: number, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v),
    z.string({ error: message }).min(min, { error: message }).max(max, { error: `Usa como máximo ${max} caracteres.` }),
  );
const optional = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v),
    z.string().max(max, { error: `Usa como máximo ${max} caracteres.` }).optional(),
  );

export const scheduleItemSchema = z.object({
  eventId,
  itemId: z.uuid().optional(),
  date: z.iso.date({ error: "Elige la fecha." }),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Elige la hora." }),
  title: text(2, 100, "Escribe el nombre de la actividad (mínimo 2 caracteres)."),
  description: optional(300),
  locationId: z.preprocess((v) => (v === "" ? undefined : v), z.uuid().optional()),
});

export const giftRegistrySchema = z.object({
  eventId,
  itemId: z.uuid().optional(),
  name: text(2, 80, "Escribe el nombre de la tienda o mesa (mínimo 2 caracteres)."),
  url: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z.url({ protocol: /^https$/, error: "Pega un enlace que empiece con https://" }).max(500),
  ),
});

export const bankAccountSchema = z
  .object({
    eventId,
    itemId: z.uuid().optional(),
    holderName: text(2, 100, "Escribe el nombre del titular."),
    bankName: text(2, 60, "Escribe el banco."),
    clabe: z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/\s/g, "") || undefined : v),
      z.string().refine(isValidClabe, { error: "La CLABE debe tener 18 dígitos válidos." }).optional(),
    ),
    accountNumber: z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/\s/g, "") || undefined : v),
      z.string().regex(/^\d{4,30}$/, { error: "Usa solo dígitos (4 a 30)." }).optional(),
    ),
    notes: optional(200),
  })
  .refine((data) => data.clabe || data.accountNumber, {
    error: "Indica una CLABE o un número de cuenta.",
    path: ["clabe"],
  });

export const deleteItemSchema = z.object({ eventId, itemId: z.uuid() });
