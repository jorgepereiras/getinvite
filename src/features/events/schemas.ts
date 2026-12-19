import { z } from "zod";
import { isValidTimezone, joinLocal, nowInZone } from "./domain/datetime";
import { SLUG_PATTERN } from "./domain/slug";

/**
 * Esquemas de eventos (ADR-008). Las mismas reglas las aplica la base
 * (CHECK + trigger events_before_write); aquí se validan para dar mensajes claros.
 * El organizationId NUNCA se acepta del formulario: sale de la URL verificada.
 */

const text = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value);
const optionalText = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

export const eventIdSchema = z.uuid({ error: "Evento no válido." });

export const eventTypeSchema = z.enum(["wedding", "xv"], { error: "Elige el tipo de evento." });

export const eventNameSchema = z.preprocess(
  text,
  z
    .string({ error: "Escribe el nombre del evento." })
    .min(3, { error: "Escribe al menos 3 caracteres." })
    .max(100, { error: "Usa como máximo 100 caracteres." }),
);

export const slugSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z
    .string({ error: "Escribe el enlace de tu invitación." })
    .regex(SLUG_PATTERN, {
      error: "Usa de 3 a 60 caracteres: letras minúsculas, números y guiones (sin empezar ni terminar en guion).",
    }),
);

const dateSchema = z.iso.date({ error: "Elige una fecha válida." });
const timeSchema = z.string({ error: "Elige una hora." }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, {
  error: "Elige una hora válida.",
});

export const timezoneSchema = z
  .string({ error: "Elige la zona horaria." })
  .refine(isValidTimezone, { error: "Zona horaria no válida." });

const descriptionSchema = z.preprocess(
  optionalText,
  z.string().max(500, { error: "Usa como máximo 500 caracteres." }).optional(),
);

const versionSchema = z.coerce.number().int().positive();

/** Crear evento: la fecha debe ser futura en la zona del evento. */
export const createEventSchema = z
  .object({
    type: eventTypeSchema,
    name: eventNameSchema,
    slug: slugSchema,
    date: dateSchema,
    time: timeSchema,
    timezone: timezoneSchema,
    description: descriptionSchema,
  })
  .superRefine((data, ctx) => {
    if (isValidTimezone(data.timezone) && joinLocal(data.date, data.time) <= nowInZone(data.timezone)) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "La fecha del evento debe ser futura." });
    }
  });

/** Datos generales. Al editar se permite una fecha pasada (corrección de errores). */
export const updateEventGeneralSchema = z.object({
  eventId: eventIdSchema,
  version: versionSchema,
  name: eventNameSchema,
  slug: slugSchema.optional(),
  date: dateSchema,
  time: timeSchema,
  timezone: timezoneSchema,
  description: descriptionSchema,
});

/** Fecha límite de confirmación (RN-55): ambas partes o ninguna; anterior al evento. */
export const updateRsvpDeadlineSchema = z
  .object({
    eventId: eventIdSchema,
    version: versionSchema,
    deadlineDate: z.preprocess(optionalText, dateSchema.optional()),
    deadlineTime: z.preprocess(optionalText, timeSchema.optional()),
    // S-06 / RN-54: campos opcionales del formulario de confirmación.
    askMessage: z.union([z.literal("on"), z.literal("")]).optional().transform((value) => value === "on"),
    askDietary: z.union([z.literal("on"), z.literal("")]).optional().transform((value) => value === "on"),
    // F-13 / RN-58: confirmación abierta desde el enlace general (desactivada por defecto).
    openRsvp: z.union([z.literal("on"), z.literal("")]).optional().transform((value) => value === "on"),
    openRsvpMax: z.coerce.number({ error: "Elige de 1 a 10 personas." }).int().min(1, { error: "Elige de 1 a 10 personas." }).max(10, { error: "Elige de 1 a 10 personas." }).default(1),
    eventStartsAtLocal: z.string(),
  })
  .superRefine((data, ctx) => {
    if (Boolean(data.deadlineDate) !== Boolean(data.deadlineTime)) {
      ctx.addIssue({
        code: "custom",
        path: [data.deadlineDate ? "deadlineTime" : "deadlineDate"],
        message: "Indica fecha y hora, o deja ambas vacías.",
      });
      return;
    }
    if (data.deadlineDate && data.deadlineTime) {
      const deadline = joinLocal(data.deadlineDate, data.deadlineTime);
      if (deadline >= data.eventStartsAtLocal.slice(0, 16).replace(" ", "T")) {
        ctx.addIssue({
          code: "custom",
          path: ["deadlineDate"],
          message: "La fecha límite debe ser anterior al inicio del evento.",
        });
      }
    }
  });

export const statusActionSchema = z.object({
  eventId: eventIdSchema,
  version: versionSchema,
  action: z.enum(["publish", "pause", "resume", "archive"]),
});

export const deleteEventSchema = z.object({
  eventId: eventIdSchema,
  confirmName: z.string().max(200),
});

export const selectTemplateSchema = z.object({
  eventId: eventIdSchema,
  templateId: z.enum(["romantic", "elegant", "celebration"], { error: "Elige un diseño." }),
  next: z.enum(["overview", "editor"]).default("overview"),
});

// ---------------------------------------------------------------------------
// Ubicaciones (event_locations; S-11: solo enlaces de Google Maps y Waze)
// ---------------------------------------------------------------------------
const MAPS_URL = /^https:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/;
const WAZE_URL = /^https:\/\/((www|ul)\.)?waze\.com\//;

const optionalUrl = (pattern: RegExp, message: string) =>
  z.preprocess(optionalText, z.string().max(500).regex(pattern, { error: message }).optional());

export const locationFieldsSchema = z.object({
  name: z.preprocess(
    text,
    z.string({ error: "Escribe el nombre del lugar." }).min(2, { error: "Escribe al menos 2 caracteres." }).max(100),
  ),
  address: z.preprocess(
    text,
    z.string({ error: "Escribe la dirección." }).min(5, { error: "Escribe al menos 5 caracteres." }).max(300),
  ),
  mapsUrl: optionalUrl(MAPS_URL, "Pega un enlace de Google Maps (https://maps.app.goo.gl/… o https://www.google.com/maps/…)."),
  wazeUrl: optionalUrl(WAZE_URL, "Pega un enlace de Waze (https://waze.com/…)."),
  directions: z.preprocess(optionalText, z.string().max(500, { error: "Usa como máximo 500 caracteres." }).optional()),
  kind: z.preprocess(optionalText, z.enum(["ceremony", "reception"]).optional()),
  mediaId: z.preprocess(optionalText, z.uuid().optional()),
});

export const createLocationSchema = locationFieldsSchema.extend({ eventId: eventIdSchema });
export const updateLocationSchema = locationFieldsSchema.extend({
  eventId: eventIdSchema,
  locationId: z.uuid(),
});
export const deleteLocationSchema = z.object({ eventId: eventIdSchema, locationId: z.uuid() });
