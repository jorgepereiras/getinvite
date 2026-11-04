import { z } from "zod";
import { GROUP_MAX_PASSES } from "./domain/csv";
import { cleanName, firstDuplicate } from "./domain/names";
import { toE164 } from "./domain/phone";

/** Validación en servidor de grupos e invitados (F-09). Mismas reglas que la base. */

const uuid = z.uuid({ error: "Identificador no válido." });
const personName = z
  .string()
  .transform(cleanName)
  .pipe(z.string().min(2, { error: "Escribe al menos 2 caracteres." }).max(100, { error: "Usa como máximo 100 caracteres." }));
const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((value) => cleanName(value ?? ""))
    .pipe(z.string().max(max, { error: `Usa como máximo ${max} caracteres.` }));
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((value) => value === "on" || value === "true");

const phone = z
  .string()
  .optional()
  .transform((value, ctx) => {
    const parsed = toE164(value);
    if (parsed === null) {
      ctx.addIssue({ code: "custom", message: "Escribe 10 dígitos o el número con +código de país." });
      return z.NEVER;
    }
    return parsed ?? null;
  });

const passes = z.coerce
  .number({ error: "Escribe un número." })
  .int({ error: "Escribe un número entero." })
  .min(1, { error: "Al menos 1 pase." })
  .max(GROUP_MAX_PASSES, { error: `Máximo ${GROUP_MAX_PASSES} pases por grupo.` });

const groupFields = {
  eventId: uuid,
  name: z
    .string()
    .transform(cleanName)
    .pipe(z.string().min(2, { error: "Escribe al menos 2 caracteres." }).max(100, { error: "Usa como máximo 100 caracteres." })),
  passes,
  phone,
  label: optionalText(40),
  notes: optionalText(1000),
};

/** Alta: datos del grupo + invitados nominales iniciales (uno por renglón). */
export const createGroupSchema = z
  .object({
    ...groupFields,
    guests: z
      .string()
      .optional()
      .transform((value) => (value ?? "").split(/\r?\n/).map(cleanName).filter(Boolean)),
  })
  .superRefine((data, ctx) => {
    const tooShort = data.guests.find((name) => name.length < 2 || name.length > 100);
    if (tooShort) ctx.addIssue({ code: "custom", path: ["guests"], message: `“${tooShort}”: cada nombre debe tener de 2 a 100 caracteres.` });
    const duplicate = firstDuplicate(data.guests);
    if (duplicate) {
      ctx.addIssue({ code: "custom", path: ["guests"], message: `“${duplicate}” está repetido. Si son dos personas, distínguelas (p. ej. “${duplicate} (hijo)”).` });
    }
    if (data.guests.length > data.passes) {
      ctx.addIssue({ code: "custom", path: ["passes"], message: `Hay ${data.guests.length} invitados: necesitas al menos ${data.guests.length} pases.` });
    }
  });

export const updateGroupSchema = z.object({ ...groupFields, groupId: uuid });

export const groupRefSchema = z.object({ eventId: uuid, groupId: uuid });

export const guestFormSchema = z.object({
  eventId: uuid,
  groupId: uuid,
  guestId: uuid.optional(),
  fullName: personName,
  isChild: checkbox,
  isPrimary: checkbox,
});

export const guestRefSchema = z.object({ eventId: uuid, guestId: uuid });
export const setPrimarySchema = z.object({ eventId: uuid, groupId: uuid, guestId: uuid.nullable() });
export const moveGuestSchema = z.object({ eventId: uuid, guestId: uuid, targetGroupId: uuid });
