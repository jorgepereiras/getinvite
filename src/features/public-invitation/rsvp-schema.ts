import { z } from "@/lib/validation";

/**
 * Forma de una confirmación (F-11). Mismo contrato que
 * `private.apply_group_rsvp`; la base vuelve a validar pertenencia, capacidad
 * y fecha límite. Lo usan la acción del invitado y la del organizador.
 */

const cleanText = (max: number, message: string) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, { error: message }));

export const rsvpResponseSchema = z.object({
  guestId: z.uuid(),
  status: z.enum(["attending", "declined", "pending"]),
  dietaryNotes: cleanText(200, "Usa como máximo 200 caracteres."),
});

export const rsvpCompanionSchema = z.object({
  fullName: z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, { error: "Escribe el nombre del acompañante." }).max(100, { error: "Usa como máximo 100 caracteres." })),
  dietaryNotes: cleanText(200, "Usa como máximo 200 caracteres."),
});

export const rsvpPayloadSchema = z.object({
  responses: z.array(rsvpResponseSchema).max(20),
  companions: z.array(rsvpCompanionSchema).max(20),
  message: z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim())
    .pipe(z.string().max(500, { error: "El mensaje admite hasta 500 caracteres." })),
});

/** Envío del invitado: además, id de envío (idempotencia) y campo trampa contra bots. */
export const guestRsvpSchema = rsvpPayloadSchema
  .extend({
    submissionId: z.uuid(),
    website: z.string().max(0).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.responses.some((response) => response.status === "pending")) {
      ctx.addIssue({ code: "custom", path: ["responses"], message: "Indica si cada persona asistirá." });
    }
  });

export type RsvpPayload = z.input<typeof rsvpPayloadSchema>;

export const rsvpSummarySchema = z.object({
  passes: z.number(),
  attending: z.number(),
  declined: z.number(),
  pending: z.number(),
  companions: z.number(),
  respondedAt: z.string().nullable(),
  duplicate: z.boolean().optional(),
});
export type RsvpSummary = z.infer<typeof rsvpSummarySchema>;

/** Mensajes para los códigos de la base (sin revelar detalles internos). */
export const RSVP_ERRORS: Record<string, string> = {
  RSVP_CLOSED: "El periodo de confirmación terminó. Si necesitas un cambio, contacta a los anfitriones.",
  RSVP_DISABLED: "Esta invitación no recibe confirmaciones en línea.",
  RSVP_INCOMPLETE: "Indica si cada persona del grupo asistirá.",
  PASSES_EXCEEDED: "Hay más asistentes que lugares disponibles para tu grupo.",
  INVALID_PAYLOAD: "Revisa los datos e inténtalo de nuevo.",
  NOT_FOUND: "Este enlace no es válido. Contacta a los anfitriones.",
};

/** Resultado para el invitado: resumen y, si alguien asiste, la imagen de su pase (MP+4). */
export type RsvpResult = RsvpSummary & { passQr: string | null };
