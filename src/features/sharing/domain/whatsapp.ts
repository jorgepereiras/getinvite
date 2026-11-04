/**
 * Compartir por WhatsApp (F-15, RN-65 a RN-67). Código puro: sin envío
 * automático ni API de WhatsApp Business; solo enlaces `wa.me` que el
 * organizador abre y envía a mano.
 */

export const TEMPLATE_VARIABLES = ["grupo", "pases", "enlace", "evento", "fecha_limite"] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];
export type TemplateValues = Record<TemplateVariable, string>;

export const TEMPLATE_MAX_LENGTH = 1000;

export const VARIABLE_LABELS: Record<TemplateVariable, string> = {
  grupo: "Nombre del grupo",
  pases: "Número de pases",
  enlace: "Enlace personal (obligatorio)",
  evento: "Nombre del evento",
  fecha_limite: "Fecha límite para confirmar",
};

/** Texto predeterminado por tipo de evento (si el organizador no lo personaliza). */
export const DEFAULT_TEMPLATES: Record<"wedding" | "xv", string> = {
  wedding:
    "¡Hola, {grupo}! 💍\n\nCon mucha alegría queremos invitarles a {evento}. Hemos reservado {pases} lugar(es) para ustedes.\n\nAquí está su invitación; por favor confirmen su asistencia antes del {fecha_limite}:\n{enlace}",
  xv: "¡Hola, {grupo}! ✨\n\nMe encantaría que me acompañaran en {evento}. Reservé {pases} lugar(es) para ustedes.\n\nAquí está su invitación; por favor confirmen antes del {fecha_limite}:\n{enlace}",
};

/** Mensaje para compartir el enlace público (sin datos de un grupo). */
export function publicShareText(eventName: string, link: string): string {
  return `¡Te invitamos a ${eventName}! 🎉\n\nAquí está la invitación:\n${link}`;
}

const PLACEHOLDER = /\{([^{}]*)\}/g;

/** Errores de una plantilla: variables fuera del catálogo, falta {enlace}, longitud. */
export function validateTemplate(template: string): string[] {
  const errors: string[] = [];
  if (template.trim().length === 0) errors.push("Escribe el mensaje.");
  if (template.length > TEMPLATE_MAX_LENGTH) errors.push(`Usa como máximo ${TEMPLATE_MAX_LENGTH} caracteres.`);
  if (!template.includes("{enlace}")) errors.push("El mensaje debe incluir {enlace}.");
  const unknown = [...template.matchAll(PLACEHOLDER)]
    .map((match) => match[1] ?? "")
    .filter((name) => !TEMPLATE_VARIABLES.includes(name as TemplateVariable));
  if (unknown.length) errors.push(`Variables no válidas: ${[...new Set(unknown)].map((name) => `{${name}}`).join(", ")}.`);
  return errors;
}

/** Sustituye las variables del catálogo (las desconocidas se dejan tal cual). */
export function renderTemplate(template: string, values: TemplateValues): string {
  return template.replace(PLACEHOLDER, (whole, name: string) =>
    TEMPLATE_VARIABLES.includes(name as TemplateVariable) ? values[name as TemplateVariable] : whole,
  );
}

/**
 * URL de WhatsApp (RN-67): con teléfono E.164 abre esa conversación; sin
 * teléfono abre el selector de contactos. El texto se codifica para URL.
 */
export function buildWhatsAppUrl(phoneE164: string | null | undefined, text: string): string {
  const digits = (phoneE164 ?? "").replace(/\D/g, "");
  const base = digits.length >= 8 ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
