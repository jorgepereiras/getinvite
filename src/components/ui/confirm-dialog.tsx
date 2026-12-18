"use client";

import { type ReactNode, type SyntheticEvent, useLayoutEffect, useRef } from "react";
import { Button, type ButtonVariant } from "./button";

/** Cierra el <dialog> que contiene al elemento del evento (botón Cancelar, envío del formulario). */
export function closeParentDialog(event: SyntheticEvent<HTMLElement>) {
  event.currentTarget.closest("dialog")?.close();
}

/**
 * Diálogo de confirmación con <dialog> nativo (foco atrapado y Esc incluidos).
 * El contenido (`children`) suele ser el formulario que ejecuta la acción; sus
 * botones usan `closeParentDialog` para cerrarlo.
 */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = "secondary",
  title,
  description,
  children,
}: {
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Next conserva oculta la página anterior al navegar (Activity). Un modal que
  // siguiera abierto ahí dejaría inerte la página nueva: se cierra al ocultarse.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

  return (
    <>
      <Button variant={triggerVariant} onClick={() => dialogRef.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="confirm-dialog-title"
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-lg backdrop:bg-ink/40"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id="confirm-dialog-title" className="font-display text-display-md font-medium">
            {title}
          </h2>
          <div className="text-ink-muted">{description}</div>
          {children}
        </div>
      </dialog>
    </>
  );
}
