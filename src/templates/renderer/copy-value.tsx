"use client";

import { useState } from "react";

/** Valor con botón "Copiar" (CLABE, número de cuenta). */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex flex-wrap items-center justify-center gap-2">
      <span className="inv-muted">{label}:</span>
      <span className="font-mono tracking-wide">{value}</span>
      <button
        type="button"
        className="inv-choice flex-none px-3 text-[0.875rem]"
        style={{ minHeight: 36 }}
        aria-label={`Copiar ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "✓ Copiado" : "Copiar"}
      </button>
    </span>
  );
}
