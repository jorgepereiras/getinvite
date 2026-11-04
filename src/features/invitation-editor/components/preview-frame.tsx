"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { PREVIEW_MESSAGE } from "./live-preview";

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
export function PreviewFrame({ src, payload }: { src: string; payload: unknown }) {
  const [device, setDevice] = useState<Device>("mobile");
  const [scale, setScale] = useState(1);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const payloadRef = useRef(payload);

  // Envía el borrador en cada cambio (y cuando la vista previa avisa que está lista).
  useEffect(() => {
    payloadRef.current = payload;
    iframeRef.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, payload }, window.location.origin);
  }, [payload]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if ((event.data as { type?: string } | null)?.type === `${PREVIEW_MESSAGE}:ready`) {
        iframeRef.current?.contentWindow?.postMessage(
          { type: PREVIEW_MESSAGE, payload: payloadRef.current },
          window.location.origin,
        );
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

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
    <div className="flex h-full min-h-[520px] flex-col gap-3">
      <div role="group" aria-label="Dispositivo de la vista previa" className="flex gap-1 self-center rounded-full bg-surface-sunken p-1">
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
            {option === "mobile" ? "Móvil" : "Escritorio"}
          </button>
        ))}
      </div>
      <div ref={containerRef} className="relative flex-1 overflow-hidden rounded-lg bg-surface-sunken">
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
