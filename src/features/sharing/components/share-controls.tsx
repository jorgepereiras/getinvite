"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { type ActionResult } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils/cn";

/**
 * Abre WhatsApp con el mensaje prellenado (RN-65, RN-67). No envía nada: el
 * organizador pulsa "Enviar" en WhatsApp. Si recibe `markSent`, marca el grupo
 * como enviado (RN-68, sin garantía de entrega).
 */
export function WhatsAppButton({
  href,
  label = "WhatsApp",
  ariaLabel,
  markSent,
  size = "sm",
}: {
  href: string;
  label?: string;
  ariaLabel?: string;
  markSent?: () => Promise<ActionResult>;
  size?: "sm" | "md";
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel ?? label}
      onClick={() => {
        if (!markSent) return;
        startTransition(async () => {
          const result = await markSent();
          if (result.ok) router.refresh();
        });
      }}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1f7a4d] font-semibold text-white hover:brightness-95",
        size === "sm" ? "h-9 px-3 text-body-sm" : "h-11 px-5 text-body",
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
      </svg>
      {label}
    </a>
  );
}

/** Marca manual de envío (RN-68). */
export function SentToggle({
  sent,
  eventId,
  groupId,
  action,
}: {
  sent: boolean;
  eventId: string;
  groupId: string;
  action: (input: unknown) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await action({ eventId, groupId, sent: !sent });
          if (result.ok) router.refresh();
        })
      }
    >
      {sent ? "Marcar como no enviado" : "Marcar como enviado"}
    </Button>
  );
}

/** Vista previa del QR (PNG generado en el servidor) y descarga. */
export function QrPreview({ src, label, downloadLabel = "Descargar QR" }: { src: string; label: string; downloadLabel?: string }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- PNG privado generado por el Route Handler */}
      <img src={src} alt={label} width={112} height={112} className="size-28 rounded-md border border-line bg-white p-1" data-testid="qr-image" />
      <a href={`${src}?download=1`} download className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-3 text-body-sm font-semibold text-ink hover:bg-paper">
        {downloadLabel}
      </a>
    </div>
  );
}
