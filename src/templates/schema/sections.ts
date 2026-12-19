import { z } from "@/lib/validation";
import { type SectionMedia } from "./media";
import { canonicalVideoUrl, parseHashtag, parseInstagramUser, parseVideoUrl } from "./links";
import { hexColor, line, lines, optionalLine, optionalParagraphs } from "./text";

/**
 * Esquema JSON tipado y versionado de las secciones de una invitación (ADR-028).
 *
 * Cada sección se guarda como fila de `event_sections`:
 *   { id, type, sortOrder, isVisible, schemaVersion, config }
 * `config` es JSON validado aquí. Reglas de seguridad:
 * - Solo se leen claves conocidas (las desconocidas se descartan).
 * - Todo texto se acota y se renderiza como texto plano: nunca HTML ni código.
 * - Los enlaces (mapas, mesas de regalos, hoteles) viven en tablas propias con
 *   validación en la base. Excepción: el video se guarda aquí, pero se reduce a un
 *   identificador de YouTube o Vimeo cada vez que se lee (links.ts).
 */

export const SECTION_TYPES = [
  "hero",
  "couple_or_host",
  "intro",
  "story",
  "countdown",
  "event_details",
  "schedule",
  "location",
  "dress_code",
  "gallery",
  "gift_registry",
  "rsvp",
  "important_people",
  "lodging",
  "quote",
  "social",
  "video",
  "footer",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** Posición fija del cierre; las secciones intermedias usan 1..98 (CHECK de event_sections). */
export const FOOTER_SORT_ORDER = 99;

/** Nombres del catálogo (documentación y UI del editor). */
export const SECTION_LABELS: Record<SectionType, string> = {
  hero: "Portada",
  couple_or_host: "Familia y padrinos",
  intro: "Bienvenida",
  story: "Nuestra historia",
  countdown: "Cuenta regresiva",
  event_details: "Fecha y hora",
  schedule: "Programa",
  location: "Lugar",
  dress_code: "Vestimenta",
  gallery: "Galería de fotos",
  gift_registry: "Mesa de regalos",
  rsvp: "Confirmar asistencia",
  important_people: "Personas importantes",
  lodging: "Hospedaje",
  quote: "Frase",
  social: "Instagram y hashtag",
  video: "Video",
  footer: "Despedida",
};

const title = optionalLine(80);

// ---------------------------------------------------------------------------
// Esquemas v1 por tipo
// ---------------------------------------------------------------------------
const heroV1 = z.object({
  eyebrow: optionalLine(40), // p. ej. "Nuestra boda" / "Mis XV años"
  title: optionalLine(80), // nombres
  subtitle: optionalLine(120),
  phrase: optionalParagraphs(200),
});

const coupleOrHostV1 = z.object({
  title,
  items: z
    .array(z.object({ role: optionalLine(60), names: lines(160) }))
    .max(12)
    .default([]),
});

const introV1 = z.object({ title, text: optionalParagraphs(1000) });

const storyV1 = z.object({
  title,
  text: optionalParagraphs(2000),
  milestones: z
    .array(z.object({ date: optionalLine(40), text: lines(300) }))
    .max(10)
    .default([]),
});

const countdownV1 = z.object({
  title,
  zeroMessage: optionalLine(120),
  afterMessage: optionalLine(160),
});

const eventDetailsV1 = z.object({ title, note: optionalParagraphs(300) });

const scheduleV1 = z.object({ title, intro: optionalParagraphs(300) });

const locationV1 = z.object({ title, intro: optionalParagraphs(300) });

const namedColor = z.object({ name: line(40), hex: hexColor });

const dressCodeV1 = z.object({
  title,
  code: z.enum(["formal", "black_tie", "cocktail", "smart_casual", "other"]).optional(),
  description: optionalParagraphs(300),
  suggestedColors: z.array(namedColor).max(6).default([]),
  avoidColors: z.array(namedColor).max(6).default([]),
});

const galleryV1 = z.object({ title });

const giftRegistryV1 = z.object({
  title,
  intro: optionalParagraphs(400),
  envelopeText: optionalParagraphs(300),
});

const rsvpV1 = z.object({ title, intro: optionalParagraphs(400) });

const footerV1 = z.object({
  closingMessage: optionalParagraphs(200),
  signature: optionalLine(80),
});

const importantPeopleV1 = z.object({ title, intro: optionalParagraphs(300) });

const lodgingV1 = z.object({ title, intro: optionalParagraphs(300) });

const quoteV1 = z.object({ text: optionalParagraphs(300), author: optionalLine(80) });

/** Texto opcional que se normaliza o se rechaza con un mensaje para el organizador. */
const normalized = (normalize: (value: string) => string | null, error: string) =>
  optionalLine(500).transform((value, ctx) => {
    if (value === undefined) return undefined;
    const result = normalize(value);
    if (result !== null) return result;
    ctx.addIssue({ code: "custom", message: error });
    return z.NEVER;
  });

const socialV1 = z.object({
  title,
  text: optionalParagraphs(300),
  instagram: normalized(parseInstagramUser, "Escribe solo el usuario de Instagram, por ejemplo @ana.y.luis."),
  hashtag: normalized(parseHashtag, "Escribe un hashtag con letras y números, sin signos."),
});

const videoV1 = z.object({
  title,
  text: optionalParagraphs(300),
  url: normalized((value) => {
    const video = parseVideoUrl(value);
    return video ? canonicalVideoUrl(video) : null;
  }, "Pega el enlace de un video de YouTube o Vimeo."),
});

/**
 * Registro de versiones. Para evolucionar un tipo:
 * 1. agregar `schemas[2]` y subir `current`;
 * 2. agregar `migrations[1]` que transforme un JSON v1 en uno v2.
 * Las configuraciones guardadas se migran al leer (nunca se pierden).
 */
type SectionSchemaEntry = {
  current: number;
  schemas: Record<number, z.ZodType>;
  migrations: Record<number, (config: unknown) => unknown>;
};

const v1 = (schema: z.ZodType): SectionSchemaEntry => ({ current: 1, schemas: { 1: schema }, migrations: {} });

export const SECTION_SCHEMAS: Record<SectionType, SectionSchemaEntry> = {
  hero: v1(heroV1),
  couple_or_host: v1(coupleOrHostV1),
  intro: v1(introV1),
  story: v1(storyV1),
  countdown: v1(countdownV1),
  event_details: v1(eventDetailsV1),
  schedule: v1(scheduleV1),
  location: v1(locationV1),
  dress_code: v1(dressCodeV1),
  gallery: v1(galleryV1),
  gift_registry: v1(giftRegistryV1),
  rsvp: v1(rsvpV1),
  important_people: v1(importantPeopleV1),
  lodging: v1(lodgingV1),
  quote: v1(quoteV1),
  social: v1(socialV1),
  video: v1(videoV1),
  footer: v1(footerV1),
};

/** Configuración validada (versión actual) por tipo. */
export type SectionConfigMap = {
  hero: z.infer<typeof heroV1>;
  couple_or_host: z.infer<typeof coupleOrHostV1>;
  intro: z.infer<typeof introV1>;
  story: z.infer<typeof storyV1>;
  countdown: z.infer<typeof countdownV1>;
  event_details: z.infer<typeof eventDetailsV1>;
  schedule: z.infer<typeof scheduleV1>;
  location: z.infer<typeof locationV1>;
  dress_code: z.infer<typeof dressCodeV1>;
  gallery: z.infer<typeof galleryV1>;
  gift_registry: z.infer<typeof giftRegistryV1>;
  rsvp: z.infer<typeof rsvpV1>;
  important_people: z.infer<typeof importantPeopleV1>;
  lodging: z.infer<typeof lodgingV1>;
  quote: z.infer<typeof quoteV1>;
  social: z.infer<typeof socialV1>;
  video: z.infer<typeof videoV1>;
  footer: z.infer<typeof footerV1>;
};

export type ParsedSection = {
  [T in SectionType]: {
    id: string;
    type: T;
    sortOrder: number;
    schemaVersion: number;
    config: SectionConfigMap[T];
    /** Fotos propias de la sección, ya recortadas al límite de la plantilla. */
    media: SectionMedia;
  };
}[SectionType];

export type SectionIssue = { sectionId: string; type: string; reason: string };

export type SectionParseResult<T extends SectionType = SectionType> =
  | { ok: true; config: SectionConfigMap[T]; version: number }
  | { ok: false; reason: string };

export function isSectionType(value: unknown): value is SectionType {
  return typeof value === "string" && (SECTION_TYPES as readonly string[]).includes(value);
}

/**
 * Valida (y migra) la configuración de una sección. Nunca lanza: un error en
 * una sección no debe romper la invitación completa.
 */
export function parseSectionConfig<T extends SectionType>(
  type: T,
  version: number,
  config: unknown,
): SectionParseResult<T> {
  const entry = SECTION_SCHEMAS[type];
  if (!Number.isInteger(version) || version < 1) return { ok: false, reason: "versión inválida" };
  if (version > entry.current) {
    return { ok: false, reason: `versión ${version} más reciente que la soportada (${entry.current})` };
  }
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return { ok: false, reason: "la configuración debe ser un objeto" };
  }

  let data: unknown = config;
  try {
    for (let v = version; v < entry.current; v += 1) {
      const migrate = entry.migrations[v];
      if (!migrate) return { ok: false, reason: `falta la migración ${v}→${v + 1}` };
      data = migrate(data);
    }
  } catch {
    return { ok: false, reason: "falló la migración de versión" };
  }

  const schema = entry.schemas[entry.current];
  if (!schema) return { ok: false, reason: "esquema no registrado" };
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, reason: `${first?.path.join(".") || "config"}: ${first?.message ?? "inválida"}` };
  }
  return { ok: true, config: parsed.data as SectionConfigMap[T], version: entry.current };
}
