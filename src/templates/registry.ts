/**
 * Catálogo de plantillas en código (ADR-007, UX-02). Debe coincidir con la tabla
 * `templates` (migración 0003); una prueba de integración lo verifica.
 * El renderizador de invitaciones se implementará en la iteración del editor.
 */
export type EventType = "wedding" | "xv";

export type TemplateManifest = {
  id: "romantic" | "elegant" | "celebration";
  name: string;
  tagline: string;
  eventTypes: readonly EventType[];
  /** Muestra de la paleta por defecto (docs/ux/invitation-themes.md). */
  swatches: readonly string[];
};

export const TEMPLATES: readonly TemplateManifest[] = [
  {
    id: "romantic",
    name: "Romantic",
    tagline: "Papelería de jardín al atardecer: suave, luminosa e íntima.",
    eventTypes: ["wedding"],
    swatches: ["#FBF6F2", "#F4E9E4", "#D4A9A3", "#94474F", "#3B2A2A"],
  },
  {
    id: "elegant",
    name: "Elegant",
    tagline: "Etiqueta de alto contraste con filetes dorados.",
    eventTypes: ["wedding", "xv"],
    swatches: ["#121417", "#1B1E23", "#A88A4E", "#C9A862", "#F2EDE3"],
  },
  {
    id: "celebration",
    name: "Celebration",
    tagline: "Fiesta luminosa y glamorosa, joven sin ser infantil.",
    eventTypes: ["xv"],
    swatches: ["#FFF7FA", "#FCE4EF", "#E7B04B", "#A8195F", "#2A1730"],
  },
];

export function templatesFor(type: EventType): TemplateManifest[] {
  return TEMPLATES.filter((template) => template.eventTypes.includes(type));
}

export function getTemplate(id: string | null | undefined): TemplateManifest | undefined {
  return TEMPLATES.find((template) => template.id === id);
}
