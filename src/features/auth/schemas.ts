import { z } from "zod";

/**
 * Esquemas compartidos cliente/servidor (ADR-008).
 * Política de contraseña alineada con Supabase Auth: mínimo 8 caracteres con
 * letras y dígitos (supabase/config.toml y panel). Máximo 72: límite de bcrypt.
 */

const normalizedText = (value: unknown) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;

export const emailSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email({ error: "Escribe un correo electrónico válido." }).max(254, {
    error: "El correo es demasiado largo.",
  }),
);

export const passwordSchema = z
  .string({ error: "Escribe una contraseña." })
  .min(8, { error: "Usa al menos 8 caracteres." })
  .max(72, { error: "Usa como máximo 72 caracteres." })
  .refine((value) => /[A-Za-zÀ-ÿ]/.test(value) && /\d/.test(value), {
    error: "Incluye letras y números.",
  });

export const fullNameSchema = z.preprocess(
  normalizedText,
  z
    .string({ error: "Escribe tu nombre." })
    .min(2, { error: "Escribe al menos 2 caracteres." })
    .max(80, { error: "Usa como máximo 80 caracteres." }),
);

/** Nombre de organización opcional en el registro: vacío = nombre por defecto. */
const optionalOrganizationName = z.preprocess(
  (value) => {
    const text = normalizedText(value);
    return text === "" ? undefined : text;
  },
  z
    .string()
    .min(2, { error: "Escribe al menos 2 caracteres o déjalo vacío." })
    .max(80, { error: "Usa como máximo 80 caracteres." })
    .optional(),
);

export const signUpSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordSchema,
  organizationName: optionalOrganizationName,
  acceptTerms: z.literal("on", {
    error: "Debes aceptar los términos y el aviso de privacidad.",
  }),
});

export const signInSchema = z.object({
  email: emailSchema,
  // Al iniciar sesión no se revela la política: solo se exige un valor.
  password: z.string({ error: "Escribe tu contraseña." }).min(1, { error: "Escribe tu contraseña." }).max(72),
  next: z.string().optional(),
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const newPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string({ error: "Confirma tu contraseña." }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Las contraseñas no coinciden.",
    path: ["confirmPassword"],
  });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
