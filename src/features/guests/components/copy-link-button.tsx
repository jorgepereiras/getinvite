"use client";

import { useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/** Copia el enlace personalizado del grupo; si el portapapeles falla, lo muestra para copiarlo a mano. */
export function CopyLinkButton({
  link,
  label = "Copiar enlace",
  size = "sm",
  variant = "secondary",
  groupName,
}: {
  link: string;
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  groupName?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("manual");
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <Button size={size} variant={variant} onClick={copy} aria-label={groupName ? `${label} de ${groupName}` : label}>
        {state === "copied" ? "✓ Copiado" : label}
      </Button>
      <span aria-live="polite" className="sr-only">
        {state === "copied" ? "Enlace copiado" : ""}
      </span>
      {state === "manual" ? (
        <input readOnly value={link} aria-label="Enlace del grupo" onFocus={(event) => event.target.select()} className="h-9 rounded-md border border-line-strong bg-surface px-2 text-body-sm" />
      ) : null}
    </span>
  );
}
