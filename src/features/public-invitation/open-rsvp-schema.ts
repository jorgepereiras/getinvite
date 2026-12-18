import { z } from "@/lib/validation";
import { toE164 } from "@/features/guests/domain/phone";

/**
 * Confirmación abierta desde el enlace general (F-13, RN-59). Mismo contrato
 * que `submit_open_rsvp`; la base vuelve a validar todo, incluido el máximo de
 * asistentes del evento y la fecha límite.
 */

export const OPEN_RSVP_MAX_ATTENDEES = 10;

const personName = (message: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, { error: message }).max(100, { error: "Usa como máximo 100 caracteres." }));

export const openRsvpSchema = z
  .object({
    submissionId: z.uuid(),
    /** Campo trampa: debe llegar vacío. */
    website: z.string().max(0).optional(),
    fullName: personName("Escribe tu nombre y apellido."),
    attending: z.boolean({ error: "Indica si asistirás." }),
    attendees: z.number().int().min(1).max(OPEN_RSVP_MAX_ATTENDEES),
    companions: z.array(personName("Escribe el nombre de cada acompañante.")).max(OPEN_RSVP_MAX_ATTENDEES - 1),
    phone: z
      .string()
      .max(30)
      .optional()
      .transform((value, ctx) => {
        // toE164: undefined = vacío (sin teléfono); null = no válido.
        const normalized = toE164(value);
        if (normalized === null) {
          ctx.addIssue({ code: "custom", message: "Escribe un teléfono de 10 dígitos o con +código de país." });
          return z.NEVER;
        }
        return normalized ?? null;
      }),
    message: z
      .string()
      .optional()
      .transform((value) => (value ?? "").trim())
      .pipe(z.string().max(500, { error: "El mensaje admite hasta 500 caracteres." })),
  })
  .superRefine((data, ctx) => {
    if (data.attending && data.companions.length !== data.attendees - 1) {
      ctx.addIssue({ code: "custom", path: ["companions"], message: "Escribe el nombre de cada acompañante." });
    }
  })
  .transform((data) => (data.attending ? data : { ...data, attendees: 1, companions: [] }));

export type OpenRsvpInput = z.input<typeof openRsvpSchema>;

/** Mensajes para los códigos de la base (sin revelar detalles internos). */
export const OPEN_RSVP_ERRORS: Record<string, string> = {
  OPEN_RSVP_DISABLED: "Esta invitación no recibe confirmaciones sin enlace personal. Usa el enlace que te enviaron los anfitriones.",
  RSVP_DISABLED: "Esta invitación no recibe confirmaciones en línea.",
  RSVP_CLOSED: "El periodo de confirmación terminó. Si necesitas un cambio, contacta a los anfitriones.",
  TOO_MANY_ATTENDEES: "Son más personas de las que se pueden confirmar desde aquí. Contacta a los anfitriones.",
  OPEN_RSVP_LIMIT: "Por ahora no podemos recibir más respuestas. Contacta a los anfitriones.",
  INVALID_PAYLOAD: "Revisa los datos e inténtalo de nuevo.",
  NOT_FOUND: "Esta invitación no está disponible.",
};
