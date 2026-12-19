"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";

/** Lado mayor de la imagen que se analiza: suficiente para un QR en pantalla y ligero en celulares. */
const SCAN_SIZE = 640;
const SCAN_EVERY_MS = 120;

function cameraProblem(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Permite el uso de la cámara en los ajustes de tu navegador y vuelve a intentarlo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No encontramos una cámara en este dispositivo.";
  if (name === "NotReadableError") return "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.";
  return "No pudimos abrir la cámara en este navegador.";
}

/**
 * Lector de QR con la cámara (getUserMedia + jsqr: BarcodeDetector no existe en
 * iOS Safari). La imagen se analiza en el dispositivo y no se guarda ni se envía.
 * Entrega el primer código leído; el padre lo desmonta para apagar la cámara.
 */
export function QrScanner({ onCode }: { onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const deliver = useEffectEvent(onCode);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin cámara");
        const [{ default: jsQR }, media] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then((opened) => {
            stream = opened;
            if (stopped) opened.getTracks().forEach((track) => track.stop());
            return opened;
          }),
        ]);
        const element = video.current;
        if (stopped || !element) return media.getTracks().forEach((track) => track.stop());
        element.srcObject = media;
        await element.play();
        setReady(true);

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const scan = () => {
          if (stopped || !context) return;
          if (element.readyState >= 2 && element.videoWidth > 0) {
            const scale = Math.min(1, SCAN_SIZE / Math.max(element.videoWidth, element.videoHeight));
            canvas.width = Math.round(element.videoWidth * scale);
            canvas.height = Math.round(element.videoHeight * scale);
            context.drawImage(element, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
            if (found?.data) {
              stopped = true;
              navigator.vibrate?.(80);
              deliver(found.data);
              return;
            }
          }
          timer = setTimeout(scan, SCAN_EVERY_MS);
        };
        scan();
      } catch (error) {
        // Al desmontar, play() se interrumpe: no es un problema de la cámara.
        if (!stopped) setProblem(cameraProblem(error));
      }
    }
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (problem) {
    return (
      <InlineAlert tone="warning" title="No se puede usar la cámara">
        {problem} También puedes buscar al grupo por nombre.
      </InlineAlert>
    );
  }
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-ink">
      <video ref={video} muted playsInline aria-label="Cámara para leer el pase" className="h-full w-full object-cover" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-[15%] rounded-xl border-4 border-white/80" />
      <p role="status" className="absolute inset-x-0 bottom-0 bg-ink/70 px-4 py-3 text-center font-semibold text-white">
        {ready ? "Pon el código dentro del cuadro" : "Abriendo la cámara…"}
      </p>
    </div>
  );
}
