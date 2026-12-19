import { type ReactNode } from "react";
import { type InvitationModel } from "../schema/invitation";

/** Dónde se renderiza la invitación (cambia textos y acciones, nunca la seguridad). */
export type RenderMode = "public" | "preview" | "demo";

/** Datos bancarios de la mesa de regalos: solo en el enlace personal (D-06). */
export type PersonalBankAccount = {
  id: string;
  holderName: string;
  bankName: string;
  clabe: string | null;
  accountNumber: string | null;
  notes: string | null;
};

/** Enlace personal de un grupo (/i/{token}): saludo, confirmación y datos privados del grupo. */
export type PersonalContext = {
  groupName: string;
  passes: number;
  /** Formulario o estado de confirmación (componente de la app, no del motor). */
  rsvp: ReactNode;
  bankAccounts: PersonalBankAccount[];
};

export type RenderContext = {
  model: InvitationModel;
  mode: RenderMode;
  /** URL pública base del bucket de imágenes (termina en "/"). */
  mediaBaseUrl: string;
  /**
   * Instante de la petición (ms). `null` en páginas prerenderizadas (demos):
   * no se calcula nada que dependa de la hora en el servidor.
   */
  now: number | null;
  /** Solo en /i/{token}. */
  personal?: PersonalContext;
  /**
   * Solo en /e/{slug} con la confirmación abierta activa (F-13): formulario de
   * la app (el motor no conoce acciones ni datos privados).
   */
  openRsvp?: ReactNode;
  /** "Agregar a mi calendario" (UX-04): solo /e/{slug} e /i/{token}; nunca en vista previa ni demostraciones. */
  calendarHref?: string;
};

const DEFAULT_TITLES: Record<string, { wedding: string; xv: string }> = {
  couple_or_host: { wedding: "Con la bendición de", xv: "Me acompañan" },
  story: { wedding: "Nuestra historia", xv: "Sobre mí" },
  countdown: { wedding: "Cuenta regresiva", xv: "Cuenta regresiva" },
  event_details: { wedding: "¿Cuándo?", xv: "¿Cuándo?" },
  schedule: { wedding: "Programa", xv: "Programa" },
  location: { wedding: "¿Dónde?", xv: "¿Dónde?" },
  dress_code: { wedding: "Código de vestimenta", xv: "Código de vestimenta" },
  gallery: { wedding: "Galería", xv: "Galería" },
  gift_registry: { wedding: "Mesa de regalos", xv: "Mesa de regalos" },
  rsvp: { wedding: "Confirma tu asistencia", xv: "Confirma tu asistencia" },
  important_people: { wedding: "Personas importantes", xv: "Personas importantes" },
  lodging: { wedding: "Dónde hospedarte", xv: "Dónde hospedarte" },
  social: { wedding: "Comparte con nosotros", xv: "Comparte conmigo" },
  video: { wedding: "Nuestro video", xv: "Mi video" },
};

export function sectionTitle(ctx: RenderContext, type: string, custom?: string): string {
  return custom ?? DEFAULT_TITLES[type]?.[ctx.model.event.type] ?? "";
}

export const EVENT_EYEBROW: Record<"wedding" | "xv", string> = {
  wedding: "Nuestra boda",
  xv: "Mis XV años",
};

/** Título de la invitación (portada o, si falta, el tipo de evento): metadatos, imagen y calendario. */
export function invitationTitle(model: InvitationModel): string {
  const hero = model.sections.find((section) => section.type === "hero");
  return (hero?.type === "hero" ? hero.config.title : undefined) ?? EVENT_EYEBROW[model.event.type];
}

/** Ancla estable por tipo para la navegación flotante. */
export function sectionAnchor(type: string): string {
  return `seccion-${type.replace(/_/g, "-")}`;
}
