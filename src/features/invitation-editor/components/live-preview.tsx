"use client";

import { type MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { sectionAnchor } from "@/templates/renderer/context";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";
import { buildInvitationModel } from "@/templates/schema/invitation";
import { SECTION_TYPES, type SectionType } from "@/templates/schema/sections";

/**
 * Vista previa en vivo dentro del iframe del editor.
 * Recibe el borrador del editor por postMessage (solo del MISMO origen y con el
 * tipo de mensaje esperado) y lo renderiza con el mismo motor que la página pública.
 * El contenido es datos (JSON validado), nunca código.
 * Al tocar una parte, avisa al editor para que abra sus campos.
 */
export const PREVIEW_MESSAGE = "getinvite:invitation-draft";
export const SELECT_MESSAGE = "getinvite:select-section";

/** id del elemento de cada parte en la invitación. */
const elementId = (type: SectionType) => (type === "hero" ? "portada" : sectionAnchor(type));

type Latest = { payload: unknown; focus: SectionType | null };
const EMPTY: Latest = { payload: null, focus: null };
let latest = EMPTY;
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as { type?: string; payload?: unknown; focus?: SectionType | null } | null;
    if (!data || data.type !== PREVIEW_MESSAGE) return;
    latest = { payload: data.payload, focus: data.focus ?? null };
    listeners.forEach((listener) => listener());
  };
  window.addEventListener("message", onMessage);
  // Avisa al editor que la vista previa está lista para recibir el borrador.
  window.parent?.postMessage({ type: `${PREVIEW_MESSAGE}:ready` }, window.location.origin);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("message", onMessage);
  };
}

export function LivePreview({
  initialPayload,
  mediaBaseUrl,
  fontClassName,
}: {
  initialPayload: unknown;
  mediaBaseUrl: string;
  fontClassName: string;
}) {
  const { payload: received, focus } = useSyncExternalStore(
    subscribe,
    () => latest,
    () => EMPTY,
  );
  const payload = received ?? initialPayload;
  const root = useRef<HTMLDivElement>(null);

  const model = useMemo(() => {
    try {
      return buildInvitationModel(payload);
    } catch {
      return null;
    }
  }, [payload]);

  // Marca la parte abierta en el editor. Son atributos fuera de React: se reponen si
  // la parte se vuelve a montar.
  useEffect(() => {
    for (const element of root.current?.querySelectorAll("[data-selected]") ?? []) element.removeAttribute("data-selected");
    if (focus) document.getElementById(elementId(focus))?.setAttribute("data-selected", "");
  }, [focus, model]);
  useEffect(() => {
    if (!focus) return;
    const scroll = () => document.getElementById(elementId(focus))?.scrollIntoView({ block: "start" });
    scroll();
    // En el teléfono la vista previa está oculta mientras se edita: se desplaza al mostrarse.
    window.addEventListener("resize", scroll);
    return () => window.removeEventListener("resize", scroll);
  }, [focus]);

  const onClickCapture = (event: ReactMouseEvent) => {
    const target = event.target as HTMLElement;
    const type = SECTION_TYPES.find((item) => target.closest(`#${elementId(item)}`));
    if (!type) return; // Navegación flotante: funciona como en la invitación.
    event.preventDefault();
    event.stopPropagation();
    window.parent.postMessage({ type: SELECT_MESSAGE, section: type }, window.location.origin);
  };

  if (!model) {
    return <p className="p-6 text-ink-muted">No se pudo generar la vista previa.</p>;
  }
  return (
    // El teclado usa la lista de partes del panel, que ofrece lo mismo.
    <div ref={root} data-live-preview onClickCapture={onClickCapture}>
      <InvitationRenderer model={model} mode="preview" mediaBaseUrl={mediaBaseUrl} now={null} fontClassName={fontClassName} />
    </div>
  );
}
