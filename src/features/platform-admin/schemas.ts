import { z } from "zod";
import { emailSchema, fullNameSchema } from "@/features/auth/schemas";
import { eventIdSchema, eventNameSchema, eventTypeSchema, slugSchema, timezoneSchema } from "@/features/events/schemas";
import { isValidTimezone, joinLocal, nowInZone } from "@/features/events/domain/datetime";

/** Validación en servidor del alta de clientes y la suscripción por evento (ADR-032). */

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Elige una fecha." });
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Elige una hora." });
const checkbox = z
  .union([z.literal("on"), z.literal("")])
  .optional()
  .transform((value) => value === "on");
const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim())
    .pipe(z.string().max(max, { error: `Usa como máximo ${max} caracteres.` }));
const optionalSlug = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : ""),
  z.union([z.literal(""), slugSchema]),
);

/** Datos del evento + activación opcional de la suscripción. */
const eventFields = {
  type: eventTypeSchema,
  eventName: eventNameSchema,
  slug: optionalSlug,
  date,
  time,
  timezone: timezoneSchema,
  activate: checkbox,
  until: z.union([z.literal(""), date]).optional(),
  reference: optionalText(200),
};

function refineEvent(data: { date: string; time: string; timezone: string; activate: boolean; until?: string }, ctx: z.RefinementCtx) {
  if (isValidTimezone(data.timezone) && joinLocal(data.date, data.time) <= nowInZone(data.timezone)) {
    ctx.addIssue({ code: "custom", path: ["date"], message: "La fecha del evento debe ser futura." });
  }
  if (data.activate && data.until && data.until < nowInZone(data.timezone).slice(0, 10)) {
    ctx.addIssue({ code: "custom", path: ["until"], message: "La vigencia debe ser futura." });
  }
}

export const createClientSchema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    organizationName: optionalText(80),
    ...eventFields,
  })
  .superRefine(refineEvent);

export const createClientEventSchema = z.object({ organizationId: z.uuid(), ...eventFields }).superRefine(refineEvent);

export const resetPasswordSchema = z.object({ userId: z.uuid() });

export const subscriptionSchema = z
  .object({
    eventId: eventIdSchema,
    intent: z.enum(["activate", "cancel"]),
    until: z.union([z.literal(""), date]).optional(),
    reference: optionalText(200),
    notes: optionalText(500),
  })
  .superRefine((data, ctx) => {
    if (data.intent === "activate" && !data.until) {
      ctx.addIssue({ code: "custom", path: ["until"], message: "Elige hasta cuándo es válida." });
    }
  });
