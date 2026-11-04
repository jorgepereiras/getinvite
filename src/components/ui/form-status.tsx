"use client";

import { useEffect, useRef } from "react";
import { type FormState } from "@/lib/errors/action-result";
import { InlineAlert } from "./inline-alert";

/**
 * Mensaje general del formulario tras un envío (éxito o error).
 * Mueve el foco al mensaje para que los lectores de pantalla lo anuncien.
 */
export function FormStatus({ state }: { state: FormState<unknown> }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state) ref.current?.focus();
  }, [state]);

  if (!state) return null;
  if (state.ok && !state.message) return null;

  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      {state.ok ? (
        <InlineAlert tone="success" title={state.message ?? "Listo."} />
      ) : (
        <InlineAlert tone="danger" title={state.error.message} />
      )}
    </div>
  );
}

/** Errores de un campo concreto a partir del estado del formulario. */
export function fieldErrorsOf(state: FormState<unknown>, field: string): string[] | undefined {
  if (!state || state.ok) return undefined;
  return state.error.fieldErrors?.[field];
}
