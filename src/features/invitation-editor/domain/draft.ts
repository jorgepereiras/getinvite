import { parseSectionConfig, type SectionType } from "@/templates/schema/sections";
import { type ThemeConfig, themeConfigSchema } from "@/templates/schema/theme";

/**
 * Borrador del editor (ADR-036): lo que se guarda solo y se puede deshacer.
 * Las fotos, listas y ajustes viven en sus tablas y se guardan aparte.
 */
export type DraftSection = {
  id: string;
  type: SectionType;
  isVisible: boolean;
  sortOrder: number;
  config: Record<string, unknown>;
};

export type Draft = { templateId: string; theme: ThemeConfig; sections: DraftSection[] };

/** JSON con claves ordenadas: PostgreSQL (jsonb) no conserva el orden original. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

/** Configuración tal como la guardará el servidor (mismos esquemas); si no es válida, la original. */
function normalizedConfig(section: DraftSection): unknown {
  const result = parseSectionConfig(section.type, 1, section.config);
  return result.ok ? result.config : section.config;
}

/** Huella del contenido: igual para lo escrito aquí y para lo que devuelve la base. */
export function fingerprint(draft: Draft): string {
  const theme = themeConfigSchema.safeParse(draft.theme);
  return stableStringify({
    templateId: draft.templateId,
    theme: theme.success ? theme.data : draft.theme,
    sections: [...draft.sections]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((section) => ({
        id: section.id,
        isVisible: section.isVisible,
        sortOrder: section.sortOrder,
        config: normalizedConfig(section),
      })),
  });
}

/** Motivo por sección incompleta o no válida (p. ej. un elemento recién agregado y vacío). */
export function sectionErrors(sections: DraftSection[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const section of sections) {
    const result = parseSectionConfig(section.type, 1, section.config);
    if (!result.ok) errors[section.id] = result.reason;
  }
  return errors;
}

/**
 * Lo que se puede guardar ahora: una sección incompleta conserva su último
 * contenido guardado y no impide guardar las demás.
 */
export function savable(draft: Draft, saved: Draft): Draft {
  const errors = sectionErrors(draft.sections);
  if (Object.keys(errors).length === 0) return draft;
  const previous = new Map(saved.sections.map((section) => [section.id, section.config]));
  return {
    ...draft,
    sections: draft.sections.map((section) =>
      errors[section.id] ? { ...section, config: previous.get(section.id) ?? {} } : section,
    ),
  };
}

export const isFixedSection = (type: SectionType) => type === "hero" || type === "footer";

export const bySortOrder = (sections: DraftSection[]) => [...sections].sort((a, b) => a.sortOrder - b.sortOrder);

/** Mueve una sección entre las VISIBLES intercambiando posiciones (las ocultas no cuentan). */
export function moveSection(sections: DraftSection[], id: string, direction: -1 | 1): DraftSection[] {
  const movable = bySortOrder(sections).filter((section) => section.isVisible && !isFixedSection(section.type));
  const index = movable.findIndex((section) => section.id === id);
  const source = movable[index];
  const target = movable[index + direction];
  if (!source || !target) return sections;
  return sections.map((section) =>
    section.id === source.id
      ? { ...section, sortOrder: target.sortOrder }
      : section.id === target.id
        ? { ...section, sortOrder: source.sortOrder }
        : section,
  );
}
