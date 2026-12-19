import { isSectionType, type SectionType } from "@/templates/schema/sections";

/**
 * Qué se ve en el panel del editor. Vive en la URL: el botón Atrás del teléfono
 * vuelve a la lista y otras páginas pueden enlazar a una parte concreta.
 */
export const SETTING_IDS = ["fecha", "confirmaciones", "compartir", "visibilidad"] as const;
export type SettingId = (typeof SETTING_IDS)[number];

export type EditorView =
  | { mode: "content"; section: SectionType | null }
  | { mode: "design" }
  | { mode: "settings"; setting: SettingId | null };

export function parseView(params: { get(name: string): string | null }): EditorView {
  const section = params.get("parte");
  if (section && isSectionType(section)) return { mode: "content", section };
  const setting = params.get("ajuste");
  const known = SETTING_IDS.find((id) => id === setting);
  if (known) return { mode: "settings", setting: known };
  if (params.get("vista") === "ajustes") return { mode: "settings", setting: null };
  if (params.get("vista") === "diseno") return { mode: "design" };
  return { mode: "content", section: null };
}

/** Parámetros de la URL para una vista ("" = lista de contenido). */
export function viewQuery(view: EditorView): string {
  if (view.mode === "design") return "?vista=diseno";
  if (view.mode === "settings") return view.setting ? `?ajuste=${view.setting}` : "?vista=ajustes";
  return view.section ? `?parte=${view.section}` : "";
}
