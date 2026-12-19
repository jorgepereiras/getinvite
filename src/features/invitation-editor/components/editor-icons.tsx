import { type SectionType } from "@/templates/schema/sections";
import { type SettingId } from "../domain/view";

/** Iconos de trazo del editor (decorativos: siempre acompañan a un texto). */
export function EditorIcon({ path, size = 22, className }: { path: string; size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className ?? ""}`}>
      <path d={path} />
    </svg>
  );
}

export const GLYPH = {
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  undo: "M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 8",
  check: "M5 12l5 5 9-10",
  content: "M5 4h14M12 4v16M9 20h6M5 4v3M19 4v3",
  design: "M12 21a9 9 0 1 1 9-9c0 3-2 4-4 4h-2c-2 0-2 2-1 3s0 2-2 2zM8 10h.01M12 7h.01M16 10h.01",
  settings: "M4 7h8M17 7h3M4 17h3M12 17h8M14 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
} as const;

const CALENDAR = "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4";
const CONFIRM = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6";

export const SECTION_GLYPH: Record<SectionType, string> = {
  hero: "M4 5h16v14H4zM4 15l5-4 4 3 3-2 4 3",
  intro: "M4 6h16v12H4zM4 7l8 6 8-6",
  couple_or_host: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-4 3-5 6-5s6 1 6 5M16 11a3 3 0 1 0 0-6M17 14c3 0 4 2 4 5",
  story: "M12 20C5 15 3 12 3 9a4.4 4.4 0 0 1 9-2 4.4 4.4 0 0 1 9 2c0 3-2 6-9 11z",
  countdown: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6",
  event_details: CALENDAR,
  schedule: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  location: "M12 21c5-5 7-8 7-11a7 7 0 0 0-14 0c0 3 2 6 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  dress_code: "M9 3l3 3 3-3 5 4-2 4-2-1v11H8V10l-2 1-2-4z",
  gallery: "M4 8h12v12H4zM8 8V4h12v12h-4M4 17l4-3 4 3",
  gift_registry: "M5 11h14v9H5zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-3-4s3 4 3 4zM12 7c5 0 5-4 3-4s-3 4-3 4z",
  rsvp: CONFIRM,
  important_people: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21c0-5 3-7 7-7s7 2 7 7",
  lodging: "M3 19V6M3 15h18M21 19v-6a3 3 0 0 0-3-3h-7v5M7 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  quote: "M9 7c-3 1-4 3-4 6v4h5v-5H7c0-2 1-3 2-3zM18 7c-3 1-4 3-4 6v4h5v-5h-3c0-2 1-3 2-3z",
  social: "M4 4h16v16H4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 7h.01",
  video: "M3 6h12v12H3zM15 10l6-3v10l-6-3",
  footer: "M5 5h14v11h-8l-4 4v-4H5z",
};

export const SETTING_GLYPH: Record<SettingId, string> = {
  fecha: CALENDAR,
  confirmaciones: CONFIRM,
  compartir: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  visibilidad: GLYPH.eye,
};
