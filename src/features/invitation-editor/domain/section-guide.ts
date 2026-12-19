import { SECTION_LABELS, type SectionType } from "@/templates/schema/sections";
import type { EditorData } from "../data";
import { type DraftSection } from "./draft";

/** Nombre de cada parte en el editor (en XV años la historia es de una sola persona). */
export function sectionLabel(type: SectionType, eventType: "wedding" | "xv"): string {
  return type === "story" && eventType === "xv" ? "Sobre mí" : SECTION_LABELS[type];
}

/** Ayuda en lenguaje llano para cada parte de la invitación. */
export const SECTION_HELP: Record<SectionType, string> = {
  hero: "Lo primero que verán tus invitados.",
  intro: "Un mensaje para abrir la invitación.",
  couple_or_host: "Las personas que te acompañan ese día.",
  story: "Cuenta tu historia con texto, fotos y momentos.",
  countdown: "Los días que faltan para tu evento.",
  event_details: "Cuándo es, con un botón para guardarlo en el calendario.",
  schedule: "Qué pasará y a qué hora.",
  location: "Dónde es y cómo llegar.",
  dress_code: "Ayuda a tus invitados a elegir qué ponerse.",
  gallery: "Tus fotos favoritas.",
  gift_registry: "Tiendas, cuenta bancaria o sobres.",
  rsvp: "Donde tus invitados responden si irán.",
  important_people: "Damas, chambelanes o padrinos, con foto y una frase.",
  lodging: "Hoteles para quienes vienen de fuera.",
  quote: "Una frase grande sobre una foto de fondo.",
  social: "Para que tus invitados compartan sus fotos.",
  video: "Un video de YouTube o Vimeo.",
  footer: "El mensaje con el que termina la invitación.",
};

/** Textos de ejemplo para quien no sabe qué escribir. */
export const TEXT_IDEAS: Record<"intro" | "footer", Record<"wedding" | "xv", string[]>> = {
  intro: {
    wedding: [
      "Con la alegría de compartir este momento, te invitamos a celebrar nuestra boda.",
      "Hay momentos que solo tienen sentido con las personas que queremos. Acompáñanos.",
      "Queremos que seas parte del día más importante de nuestras vidas.",
    ],
    xv: [
      "Quiero que celebres conmigo este día tan especial.",
      "Hay momentos que se guardan para siempre. Quiero compartir este contigo.",
      "Con la bendición de Dios y el amor de mi familia, te invito a celebrar mis XV años.",
    ],
  },
  footer: {
    wedding: ["Gracias por ser parte de nuestra historia.", "¡Nos vemos muy pronto!", "Con cariño, te esperamos."],
    xv: ["Gracias por ser parte de mi vida.", "¡Te espero para celebrar!", "Con cariño, te espero."],
  },
};

export type SectionSummary = {
  text: string;
  /** Falta algo para que la parte se muestre en la invitación. */
  missing: boolean;
};

const DRESS_CODES: Record<string, string> = {
  formal: "Formal",
  black_tie: "Etiqueta rigurosa",
  cocktail: "Cóctel",
  smart_casual: "Casual elegante",
  other: "Otro",
};

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
const count = (n: number, one: string, many: string) => (n > 0 ? `${n} ${n === 1 ? one : many}` : "");

type SummaryData = Pick<EditorData, "schedule" | "locations" | "people" | "lodgings" | "giftRegistries" | "bankAccounts" | "media" | "sections">;

/** Resumen de una parte para la lista del editor. */
export function summarizeSection(
  section: DraftSection,
  data: SummaryData,
  labels: { date: string; deadline: string | null },
): SectionSummary {
  const { config } = section;
  const photos = count(data.sections.find((item) => item.id === section.id)?.mediaIds.photos?.length ?? 0, "foto", "fotos");
  const filled = (text: string, whenMissing: string): SectionSummary =>
    text ? { text, missing: false } : { text: whenMissing, missing: true };

  switch (section.type) {
    case "hero":
      return filled(str(config.title), "Escribe los nombres");
    case "intro":
      return filled(str(config.text), "Escribe un mensaje");
    case "couple_or_host":
      return filled(
        list(config.items).map((item) => str(item.role) || str(item.names).split("\n")[0]).filter(Boolean).join(", ") || photos,
        "Agrega a las personas",
      );
    case "story":
      return filled(str(config.text) || count(list(config.milestones).length, "momento", "momentos") || photos, "Escribe tu historia");
    case "countdown":
      return { text: "Se actualiza sola", missing: false };
    case "event_details":
      return { text: labels.date, missing: false };
    case "schedule":
      return filled(count(data.schedule.length, "actividad", "actividades"), "Agrega una actividad");
    case "location":
      return filled(data.locations.map((location) => location.name).join(", "), "Agrega el lugar");
    case "dress_code":
      return filled(
        DRESS_CODES[str(config.code)] ||
          str(config.description) ||
          count(list(config.suggestedColors).length + list(config.avoidColors).length, "color", "colores") ||
          photos,
        "Elige el tipo de vestimenta",
      );
    case "gallery":
      return filled(count(data.media.filter((item) => item.galleryPosition !== null).length, "foto", "fotos"), "Agrega fotos");
    case "gift_registry":
      return filled(
        count(data.giftRegistries.length + data.bankAccounts.length, "opción", "opciones") || (str(config.envelopeText) ? "Lluvia de sobres" : ""),
        "Agrega una opción",
      );
    case "rsvp":
      return filled(labels.deadline ? `Hasta el ${labels.deadline}` : "", "Define la fecha límite");
    case "important_people":
      return filled(data.people.map((person) => person.name).join(", "), "Agrega a una persona");
    case "lodging":
      return filled(data.lodgings.map((hotel) => hotel.name).join(", "), "Agrega un hotel");
    case "quote":
      return filled(str(config.text), "Escribe la frase");
    case "social":
      return filled(
        [str(config.hashtag) && `#${str(config.hashtag).replace(/^#/, "")}`, str(config.instagram)].filter(Boolean).join(" · "),
        "Escribe tu hashtag o tu Instagram",
      );
    case "video":
      return filled(str(config.url) ? "Video listo" : "", "Pega el enlace del video");
    case "footer":
      return { text: str(config.closingMessage) || "Solo la firma", missing: false };
  }
}
