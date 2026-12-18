import { z } from "@/lib/validation";

/**
 * Primitivas de texto seguras para configuraciones de invitación.
 * El contenido SIEMPRE se renderiza como texto (React lo escapa): nunca se
 * interpreta como HTML ni se ejecuta. Aquí además se acotan longitudes y se
 * eliminan caracteres de control (salvo saltos de línea en textos largos).
 */

// Caracteres de control excepto \n (y \t, que se normaliza a espacio).
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

function clean(value: unknown, multiline: boolean): unknown {
  if (typeof value !== "string") return value;
  let text = value.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(CONTROL_CHARS, "");
  text = multiline
    ? text
        .split("\n")
        .map((line) => line.replace(/ {2,}/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
    : text.replace(/\s+/g, " ");
  return text.trim();
}

/** Texto de una línea, obligatorio. */
export const line = (max: number) =>
  z.preprocess((value) => clean(value, false), z.string().min(1).max(max));

/** Texto obligatorio que admite varias líneas (p. ej. nombres de anfitriones). */
export const lines = (max: number) =>
  z.preprocess((value) => clean(value, true), z.string().min(1).max(max));

/** Texto de una línea opcional ("" → indefinido). */
export const optionalLine = (max: number) =>
  z.preprocess((value) => {
    const cleaned = clean(value, false);
    return cleaned === "" ? undefined : cleaned;
  }, z.string().max(max).optional());

/** Párrafos (conserva saltos de línea; se muestran con `white-space: pre-line`). */
export const optionalParagraphs = (max: number) =>
  z.preprocess((value) => {
    const cleaned = clean(value, true);
    return cleaned === "" ? undefined : cleaned;
  }, z.string().max(max).optional());

/** Color hexadecimal #RRGGBB (nunca expresiones CSS arbitrarias). */
export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((value) => value.toUpperCase());
