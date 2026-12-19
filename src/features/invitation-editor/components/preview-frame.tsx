"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { isSectionType, type SectionType } from "@/templates/schema/sections";
import { PREVIEW_MESSAGE, SELECT_MESSAGE } from "./live-preview";

type Device = "mobile" | "desktop";

const SIZES: Record<Device, { width: number; height: number }> = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

/**
 * Vista previa en un iframe con el ANCHO REAL del dispositivo (los breakpoints
 * responsive funcionan como en un teléfono o una laptop) y escalado para caber.
 * El borrador se envía por postMessage al mismo origen.
 */
export function PreviewFrame({
  src,
  payload,
  focus,
  onSelect,
}: {
  src: string;
  payload: unknown;
  /** Parte abierta en el editor: la vista previa se desplaza hasta ella. */
  focus: SectionType | null;
  onSelect: (type: SectionType) => void;
}) {
  const [device, setDevice] = useState<Device>("mobile");
  const [scale, setScale] = useState(1);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<unknown>(null);

  // Envía el borrador en cada cambio (y cuando la vista previa avisa que está lista).
  useEffect(() => {
    messageRef.current = { type: PREVIEW_MESSAGE, payload, focus };
    iframeRef.current?.contentWindow?.postMessage(messageRef.current, window.location.origin);
  }, [payload, focus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: string; section?: string } | null;
      if (data?.type === `${PREVIEW_MESSAGE}:ready`) {
        iframeRef.current?.contentWindow?.postMessage(messageRef.current, window.location.origin);
      } else if (data?.type === SELECT_MESSAGE && data.section && isSectionType(data.section)) {
        onSelect(data.section);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onSelect]);

  // Escala el dispositivo para que quepa en el espacio disponible.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      const size = SIZES[device];
      setScale(Math.min(1, (width - 16) / size.width, (height - 16) / size.height));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [device]);

  const size = SIZES[device];

  return (
    <div className="flex h-full flex-col gap-3 p-3 lg:px-6">
      <div className="flex items-center justify-center gap-3 sm:justify-between">
        <p className="hidden text-body-sm text-ink-muted sm:block">Toca cualquier parte de la invitación para editarla.</p>
        <div role="group" aria-label="Tamaño de la vista previa" className="flex gap-1 rounded-full bg-line p-1">
          {(["mobile", "desktop"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={device === option}
              onClick={() => setDevice(option)}
              className={cn(
                "min-h-9 rounded-full px-4 text-body-sm font-semibold",
                device === option ? "bg-surface text-primary shadow-sm" : "text-ink-muted",
              )}
            >
              {option === "mobile" ? "Celular" : "Computadora"}
            </button>
          ))}
        </div>
      </div>
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <div
          className="absolute top-2 left-1/2 origin-top overflow-hidden rounded-[28px] border-8 border-ink bg-surface shadow-lg"
          style={{ width: size.width, height: size.height, transform: `translateX(-50%) scale(${scale})` }}
        >
          <iframe ref={iframeRef} src={src} title="Vista previa de la invitación" className="h-full w-full border-0" />
        </div>
      </div>
    </div>
  );
}
