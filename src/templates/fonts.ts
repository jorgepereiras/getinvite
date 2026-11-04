import {
  Abril_Fatface,
  Allura,
  Bodoni_Moda,
  Cinzel,
  Cormorant_Garamond,
  Dancing_Script,
  DM_Serif_Display,
  Great_Vibes,
  Jost,
  Lato,
  Lora,
  Marcellus,
  Montserrat,
  Nunito,
  Nunito_Sans,
  Outfit,
  Parisienne,
  Pinyon_Script,
  Playfair_Display,
  Poppins,
  Sacramento,
  Source_Sans_3,
} from "next/font/google";
import { type FontKey, type TemplateManifest } from "./registry";

/**
 * Catálogo CERRADO de fuentes de invitación (invitation-themes.md §6.1),
 * auto-hospedadas por next/font. `preload: false`: el navegador solo descarga
 * las familias que realmente usa la combinación elegida.
 * La variable CSS (--font-<clave>) la usa resolveTheme().
 */
const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-cormorant" });
const pinyon = Pinyon_Script({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-pinyon" });
const nunito = Nunito_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-nunito" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-bodoni" });
const jost = Jost({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-jost" });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], display: "swap", preload: false, weight: "400", style: ["normal", "italic"], variable: "--font-dmSerif" });
const sacramento = Sacramento({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-sacramento" });
const outfit = Outfit({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-outfit" });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false, style: ["normal", "italic"], variable: "--font-playfair" });
const greatVibes = Great_Vibes({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-greatVibes" });
const lato = Lato({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "700"], variable: "--font-lato" });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false, style: ["normal", "italic"], variable: "--font-lora" });
const parisienne = Parisienne({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-parisienne" });
const sourceSans = Source_Sans_3({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-sourceSans" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-cinzel" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-montserrat" });
const marcellus = Marcellus({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-marcellus" });
const abril = Abril_Fatface({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-abril" });
const allura = Allura({ subsets: ["latin"], display: "swap", preload: false, weight: "400", variable: "--font-allura" });
const poppins = Poppins({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "600"], variable: "--font-poppins" });
const dancing = Dancing_Script({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-dancing" });
const nunitoRound = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-nunitoRound" });

/** Fraunces ya la carga el layout raíz (fuente del panel) con la variable --font-fraunces. */
const FONTS: Record<FontKey, { variable: string }> = {
  cormorant,
  pinyon,
  nunito,
  bodoni,
  jost,
  dmSerif,
  sacramento,
  outfit,
  playfair,
  greatVibes,
  lato,
  lora,
  parisienne,
  sourceSans,
  cinzel,
  montserrat,
  marcellus,
  abril,
  allura,
  poppins,
  fraunces: { variable: "" },
  dancing,
  nunitoRound,
};

/** Clases que definen las variables de fuente de TODAS las combinaciones de una plantilla. */
export function templateFontClassName(template: TemplateManifest): string {
  const keys = new Set<FontKey>();
  for (const pairing of template.fontPairings) {
    keys.add(pairing.display);
    keys.add(pairing.body);
    if (pairing.accent) keys.add(pairing.accent);
  }
  return [...keys]
    .map((key) => FONTS[key].variable)
    .filter(Boolean)
    .join(" ");
}
