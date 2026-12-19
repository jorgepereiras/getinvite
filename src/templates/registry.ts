import { type SectionMediaLimits } from "./schema/media";
import { type SectionType } from "./schema/sections";

/**
 * Catálogo de plantillas en código (ADR-007, ADR-028, UX-02).
 * Cada plantilla es reutilizable y versionada: `version` sube cuando cambia su
 * presentación de forma incompatible. Debe coincidir con la tabla `templates`
 * (lo verifica una prueba de integración).
 *
 * Una plantilla define: tipos de evento compatibles, paletas, combinaciones
 * tipográficas, estilo de componentes y el orden sugerido de secciones.
 * El contenido lo pone cada evento (nunca la plantilla).
 */
export type EventType = "wedding" | "xv";
export type TemplateId = "romantic" | "elegant" | "celebration";

export type Palette = {
  id: string;
  name: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  accent: string;
  accentContrast: string;
  decor: string;
  line: string;
  /** Velo sobre fotografías para legibilidad del texto. */
  overlay: string;
};

/** Claves de fuentes cargadas en src/templates/fonts.ts. */
export type FontKey =
  | "cormorant"
  | "pinyon"
  | "nunito"
  | "bodoni"
  | "jost"
  | "dmSerif"
  | "sacramento"
  | "outfit"
  | "playfair"
  | "greatVibes"
  | "lato"
  | "lora"
  | "parisienne"
  | "sourceSans"
  | "cinzel"
  | "montserrat"
  | "marcellus"
  | "abril"
  | "allura"
  | "poppins"
  | "fraunces"
  | "dancing"
  | "nunitoRound";

export type FontPairing = {
  id: string;
  name: string;
  display: FontKey;
  accent: FontKey | null;
  body: FontKey;
};

/** Variaciones de presentación por plantilla (el renderizador es común). */
export type TemplateStyle = {
  heroLayout: "veil" | "framed" | "arch";
  headingCase: "normal" | "upper";
  headingItalic: boolean;
  radius: string; // CSS length
  buttonShape: "pill" | "rect";
  cardStyle: "outline" | "double" | "shadow";
  ornament: "floral" | "deco" | "confetti";
  sectionSpace: { mobile: string; desktop: string };
};

export type TemplateManifest = {
  id: TemplateId;
  version: number;
  name: string;
  tagline: string;
  eventTypes: readonly EventType[];
  palettes: readonly Palette[];
  fontPairings: readonly FontPairing[];
  style: TemplateStyle;
  /** Secciones que admiten fotos propias y cuántas (MP+1). Máximo absoluto en la base: 10. */
  sectionMedia: Partial<Record<SectionType, SectionMediaLimits>>;
};

export const TEMPLATES: readonly TemplateManifest[] = [
  {
    id: "romantic",
    version: 1,
    name: "Romantic",
    tagline: "Papelería de jardín al atardecer: suave, luminosa e íntima.",
    eventTypes: ["wedding"],
    palettes: [
      { id: "blush", name: "Rosa empolvado", bg: "#FBF6F2", surface: "#FFFFFF", surfaceAlt: "#F4E9E4", text: "#3B2A2A", textMuted: "#76615F", accent: "#94474F", accentContrast: "#FFFFFF", decor: "#D4A9A3", line: "#EAD9D2", overlay: "rgba(59,42,42,0.55)" },
      { id: "sage", name: "Salvia", bg: "#F6F7F2", surface: "#FFFFFF", surfaceAlt: "#E9EDE3", text: "#2C3328", textMuted: "#5E6858", accent: "#55694F", accentContrast: "#FFFFFF", decor: "#A9B89E", line: "#DCE2D4", overlay: "rgba(44,51,40,0.55)" },
      { id: "terracotta", name: "Terracota", bg: "#FBF4EE", surface: "#FFFFFF", surfaceAlt: "#F3E2D6", text: "#3A2620", textMuted: "#76574B", accent: "#9A4A2C", accentContrast: "#FFFFFF", decor: "#D9A587", line: "#EBD3C4", overlay: "rgba(58,38,32,0.55)" },
      { id: "lavender", name: "Lavanda", bg: "#F8F6FB", surface: "#FFFFFF", surfaceAlt: "#ECE7F3", text: "#2E2738", textMuted: "#685F75", accent: "#644E86", accentContrast: "#FFFFFF", decor: "#B9A8D3", line: "#E0D8EA", overlay: "rgba(46,39,56,0.55)" },
    ],
    fontPairings: [
      { id: "garden", name: "Jardín", display: "cormorant", accent: "pinyon", body: "nunito" },
      { id: "classic", name: "Clásica", display: "playfair", accent: "greatVibes", body: "lato" },
      { id: "watercolor", name: "Acuarela", display: "lora", accent: "parisienne", body: "sourceSans" },
    ],
    style: {
      heroLayout: "veil",
      headingCase: "normal",
      headingItalic: true,
      radius: "20px",
      buttonShape: "pill",
      cardStyle: "outline",
      ornament: "floral",
      sectionSpace: { mobile: "72px", desktop: "112px" },
    },
    sectionMedia: {
      intro: { background: 1 },
      quote: { background: 1 },
      couple_or_host: { photos: 2 },
      story: { photos: 4 },
      dress_code: { photos: 2 },
      footer: { photos: 1 },
    },
  },
  {
    id: "elegant",
    version: 1,
    name: "Elegant",
    tagline: "Etiqueta de alto contraste con filetes dorados.",
    eventTypes: ["wedding", "xv"],
    palettes: [
      { id: "night-gold", name: "Noche y oro", bg: "#121417", surface: "#1B1E23", surfaceAlt: "#16191D", text: "#F2EDE3", textMuted: "#B8B0A1", accent: "#C9A862", accentContrast: "#121417", decor: "#A88A4E", line: "#2C3036", overlay: "rgba(18,20,23,0.65)" },
      { id: "ivory-black", name: "Marfil y negro", bg: "#F7F4EE", surface: "#FFFFFF", surfaceAlt: "#EFEAE0", text: "#161616", textMuted: "#5A564F", accent: "#161616", accentContrast: "#FFFFFF", decor: "#B0924F", line: "#DDD6C8", overlay: "rgba(22,22,22,0.55)" },
      { id: "emerald", name: "Esmeralda", bg: "#0E2A25", surface: "#143630", surfaceAlt: "#11302A", text: "#F1EEE4", textMuted: "#B7C2B9", accent: "#D2B26E", accentContrast: "#0E2A25", decor: "#B89657", line: "#21463F", overlay: "rgba(14,42,37,0.65)" },
      { id: "midnight", name: "Azul medianoche", bg: "#0E1626", surface: "#152036", surfaceAlt: "#121B2E", text: "#EEF0F4", textMuted: "#AEB6C6", accent: "#CDB077", accentContrast: "#0E1626", decor: "#B39A68", line: "#24304A", overlay: "rgba(14,22,38,0.65)" },
    ],
    fontPairings: [
      { id: "etiquette", name: "Etiqueta", display: "bodoni", accent: null, body: "jost" },
      { id: "imperial", name: "Imperial", display: "cinzel", accent: null, body: "montserrat" },
      { id: "gallery", name: "Galería", display: "marcellus", accent: null, body: "lato" },
    ],
    style: {
      heroLayout: "framed",
      headingCase: "upper",
      headingItalic: false,
      radius: "2px",
      buttonShape: "rect",
      cardStyle: "double",
      ornament: "deco",
      sectionSpace: { mobile: "80px", desktop: "128px" },
    },
    sectionMedia: {
      intro: { background: 1 },
      quote: { background: 1 },
      couple_or_host: { photos: 2 },
      story: { photos: 2 },
      dress_code: { photos: 2 },
      footer: { photos: 1 },
    },
  },
  {
    id: "celebration",
    version: 1,
    name: "Celebration",
    tagline: "Fiesta luminosa y glamorosa, joven sin ser infantil.",
    eventTypes: ["xv"],
    palettes: [
      { id: "fuchsia", name: "Fucsia", bg: "#FFF7FA", surface: "#FFFFFF", surfaceAlt: "#FCE4EF", text: "#2A1730", textMuted: "#6E5672", accent: "#A8195F", accentContrast: "#FFFFFF", decor: "#E7B04B", line: "#F3D3E2", overlay: "rgba(42,23,48,0.5)" },
      { id: "lilac", name: "Lila", bg: "#FAF7FE", surface: "#FFFFFF", surfaceAlt: "#EDE3FA", text: "#24183A", textMuted: "#62567A", accent: "#6A3BA6", accentContrast: "#FFFFFF", decor: "#D9B35A", line: "#E1D4F3", overlay: "rgba(36,24,58,0.5)" },
      { id: "sky", name: "Azul cielo", bg: "#F5F9FD", surface: "#FFFFFF", surfaceAlt: "#DDEBF8", text: "#14263A", textMuted: "#4E6177", accent: "#1F5C99", accentContrast: "#FFFFFF", decor: "#D8B866", line: "#CFE0F2", overlay: "rgba(20,38,58,0.5)" },
      { id: "champagne", name: "Champagne", bg: "#FBF8F2", surface: "#FFFFFF", surfaceAlt: "#F2E8D5", text: "#2E2416", textMuted: "#6E604B", accent: "#7D5F2C", accentContrast: "#FFFFFF", decor: "#C9A45C", line: "#E8DCC5", overlay: "rgba(46,36,22,0.5)" },
      { id: "emerald", name: "Esmeralda", bg: "#F4FAF7", surface: "#FFFFFF", surfaceAlt: "#DDF0E7", text: "#123027", textMuted: "#4D6A5F", accent: "#0E6B4E", accentContrast: "#FFFFFF", decor: "#D4B25E", line: "#CDE6DA", overlay: "rgba(18,48,39,0.5)" },
    ],
    fontPairings: [
      { id: "gala", name: "Gala", display: "dmSerif", accent: "sacramento", body: "outfit" },
      { id: "pop", name: "Pop", display: "abril", accent: "allura", body: "poppins" },
      { id: "sparkle", name: "Brillo", display: "fraunces", accent: "dancing", body: "nunitoRound" },
    ],
    style: {
      heroLayout: "arch",
      headingCase: "normal",
      headingItalic: false,
      radius: "24px",
      buttonShape: "pill",
      cardStyle: "shadow",
      ornament: "confetti",
      sectionSpace: { mobile: "64px", desktop: "104px" },
    },
    sectionMedia: {
      intro: { background: 1 },
      quote: { background: 1 },
      couple_or_host: { photos: 2 },
      story: { photos: 6 },
      dress_code: { photos: 2 },
      footer: { photos: 1 },
    },
  },
];

export function templatesFor(type: EventType): TemplateManifest[] {
  return TEMPLATES.filter((template) => template.eventTypes.includes(type));
}

export function getTemplate(id: string | null | undefined): TemplateManifest | undefined {
  return TEMPLATES.find((template) => template.id === id);
}

/** Espacios de foto de una sección en esta plantilla ({} si no admite). */
export function sectionMediaLimits(template: TemplateManifest, type: SectionType): SectionMediaLimits {
  return template.sectionMedia[type] ?? {};
}

/** Plantilla por defecto cuando el evento aún no tiene (o tiene una retirada). */
export function defaultTemplateFor(type: EventType): TemplateManifest {
  const template = templatesFor(type)[0];
  if (!template) throw new Error(`Sin plantillas para ${type}`);
  return template;
}

/** Muestra de colores (tarjetas del panel). */
export function templateSwatches(template: TemplateManifest): string[] {
  const palette = template.palettes[0];
  return palette ? [palette.bg, palette.surfaceAlt, palette.decor, palette.accent, palette.text] : [];
}
