import { z } from "@/lib/validation";
import { type FontPairing, type Palette, type TemplateManifest } from "../registry";
import { hexColor } from "./text";

/**
 * Configuración del tema guardada en `events.theme` (JSON versionado).
 * Solo referencia valores del catálogo (paleta, tipografía) o colores hex
 * validados: nunca CSS arbitrario.
 */
export const THEME_SCHEMA_VERSION = 1;

export const themeConfigSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  paletteId: z.string().max(40).optional(),
  accent: hexColor.optional(),
  fontPairingId: z.string().max(40).optional(),
  ornaments: z.boolean().default(true),
  monochromeCover: z.boolean().default(false),
});
export type ThemeConfig = z.infer<typeof themeConfigSchema>;

export type ResolvedTheme = {
  palette: Palette;
  fonts: FontPairing;
  ornaments: boolean;
  monochromeCover: boolean;
  /** Variables CSS --inv-* (design-system.md §10). */
  cssVars: Record<string, string>;
  issues: string[];
};

// --- Contraste WCAG ---------------------------------------------------------
function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Resuelve el tema de una plantilla. Cualquier valor inválido se ignora y se
 * usa el valor por defecto de la plantilla (la invitación nunca se rompe).
 */
export function resolveTheme(template: TemplateManifest, raw: unknown): ResolvedTheme {
  const issues: string[] = [];
  const parsed = themeConfigSchema.safeParse(raw ?? {});
  const config: ThemeConfig = parsed.success
    ? parsed.data
    : (issues.push("tema inválido: se usan los valores por defecto"), themeConfigSchema.parse({}));

  const defaultPalette = template.palettes[0];
  const defaultFonts = template.fontPairings[0];
  if (!defaultPalette || !defaultFonts) throw new Error(`Plantilla ${template.id} incompleta`);

  let palette = template.palettes.find((p) => p.id === config.paletteId) ?? defaultPalette;
  if (config.paletteId && palette.id !== config.paletteId) issues.push(`paleta desconocida: ${config.paletteId}`);

  // Acento personalizado: solo si mantiene contraste AA con su texto y con el fondo.
  if (config.accent) {
    const ok =
      contrastRatio(config.accent, palette.accentContrast) >= 4.5 && contrastRatio(config.accent, palette.bg) >= 3;
    if (ok) palette = { ...palette, accent: config.accent };
    else issues.push(`acento ${config.accent} sin contraste suficiente: se usa el de la paleta`);
  }

  const fonts = template.fontPairings.find((f) => f.id === config.fontPairingId) ?? defaultFonts;

  const cssVars: Record<string, string> = {
    "--inv-bg": palette.bg,
    "--inv-surface": palette.surface,
    "--inv-surface-alt": palette.surfaceAlt,
    "--inv-text": palette.text,
    "--inv-text-muted": palette.textMuted,
    "--inv-accent": palette.accent,
    "--inv-accent-contrast": palette.accentContrast,
    "--inv-decor": palette.decor,
    "--inv-line": palette.line,
    "--inv-overlay": palette.overlay,
    "--inv-radius": template.style.radius,
    "--inv-section-space": template.style.sectionSpace.mobile,
    "--inv-section-space-lg": template.style.sectionSpace.desktop,
    "--inv-font-display": `var(--font-${fonts.display})`,
    "--inv-font-accent": `var(--font-${fonts.accent ?? fonts.display})`,
    "--inv-font-body": `var(--font-${fonts.body})`,
  };

  return {
    palette,
    fonts,
    ornaments: config.ornaments,
    monochromeCover: config.monochromeCover,
    cssVars,
    issues,
  };
}
