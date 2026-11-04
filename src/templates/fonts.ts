import {
  Bodoni_Moda,
  Cormorant_Garamond,
  DM_Serif_Display,
  Jost,
  Nunito_Sans,
  Outfit,
  Pinyon_Script,
  Sacramento,
} from "next/font/google";
import { type FontKey, type TemplateManifest } from "./registry";

/**
 * Catálogo cerrado de fuentes de invitación (invitation-themes.md §6.1),
 * auto-hospedadas por next/font. `preload: false`: el navegador solo descarga
 * las familias que usa la plantilla de cada invitación.
 * El nombre de la variable CSS (--font-<clave>) lo usa resolveTheme().
 */
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-cormorant", display: "swap", preload: false });
const pinyon = Pinyon_Script({ subsets: ["latin"], weight: "400", variable: "--font-pinyon", display: "swap", preload: false });
const nunito = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito", display: "swap", preload: false });
const bodoni = Bodoni_Moda({ subsets: ["latin"], variable: "--font-bodoni", display: "swap", preload: false });
const jost = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap", preload: false });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-dmSerif", display: "swap", preload: false });
const sacramento = Sacramento({ subsets: ["latin"], weight: "400", variable: "--font-sacramento", display: "swap", preload: false });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap", preload: false });

const FONTS: Record<FontKey, { variable: string }> = {
  cormorant,
  pinyon,
  nunito,
  bodoni,
  jost,
  dmSerif,
  sacramento,
  outfit,
};

/** Clases que definen las variables de fuente de TODAS las combinaciones de una plantilla. */
export function templateFontClassName(template: TemplateManifest): string {
  const keys = new Set<FontKey>();
  for (const pairing of template.fontPairings) {
    keys.add(pairing.display);
    keys.add(pairing.body);
    if (pairing.accent) keys.add(pairing.accent);
  }
  return [...keys].map((key) => FONTS[key].variable).join(" ");
}
