"use client";

import { useMemo, useSyncExternalStore } from "react";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";
import { buildInvitationModel } from "@/templates/schema/invitation";

/**
 * Vista previa en vivo dentro del iframe del editor.
 * Recibe el borrador del editor por postMessage (solo del MISMO origen y con el
 * tipo de mensaje esperado) y lo renderiza con el mismo motor que la página pública.
 * El contenido es datos (JSON validado), nunca código.
 */
export const PREVIEW_MESSAGE = "getinvite:invitation-draft";

let latest: unknown = null;
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as { type?: string; payload?: unknown } | null;
    if (!data || data.type !== PREVIEW_MESSAGE) return;
    latest = data.payload;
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
  const payload = useSyncExternalStore(
    subscribe,
    () => latest ?? initialPayload,
    () => initialPayload,
  );

  const model = useMemo(() => {
    try {
      return buildInvitationModel(payload);
    } catch {
      return null;
    }
  }, [payload]);

  if (!model) {
    return <p className="p-6 text-ink-muted">No se pudo generar la vista previa.</p>;
  }
  return (
    <InvitationRenderer model={model} mode="preview" mediaBaseUrl={mediaBaseUrl} now={null} fontClassName={fontClassName} />
  );
}
