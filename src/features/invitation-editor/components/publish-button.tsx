"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export type PublishBlocker = { title: string; description: string; actionLabel: string; onAction: () => void };

/**
 * Publicar con confirmación. Si falta algo que la persona puede resolver, el
 * diálogo lo explica y la lleva ahí. La base vuelve a verificar los requisitos.
 */
export function PublishButton({
  firstTime,
  disabled,
  blocker,
  onPublish,
}: {
  firstTime: boolean;
  disabled: boolean;
  blocker: PublishBlocker | null;
  onPublish: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [publishing, setPublishing] = useState(false);

  // Next conserva oculta la página al navegar: un modal abierto bloquearía la nueva.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => dialog?.close();
  }, []);

  const close = () => dialogRef.current?.close();
  const label = firstTime ? "Publicar" : "Publicar cambios";

  async function confirm() {
    setPublishing(true);
    try {
      await onPublish();
    } finally {
      setPublishing(false);
      close();
    }
  }

  return (
    <>
      <Button disabled={disabled || publishing} loading={publishing} aria-label={label} onClick={() => dialogRef.current?.showModal()}>
        Publicar
        {firstTime ? null : <span className="hidden sm:inline">cambios</span>}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="publish-dialog-title"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-lg backdrop:bg-ink/40"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id="publish-dialog-title" className="font-display text-display-md font-medium">
            {blocker?.title ?? (firstTime ? "¿Publicar tu invitación?" : "¿Publicar los cambios?")}
          </h2>
          <p className="text-ink-muted">
            {blocker?.description ??
              (firstTime
                ? "Quien tenga el enlace podrá verla. No enviaremos ningún mensaje a tus invitados."
                : "Tus invitados verán la nueva versión al abrir su enlace. No les enviaremos ningún mensaje.")}
          </p>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" onClick={close} disabled={publishing}>
              Ahora no
            </Button>
            {blocker ? (
              <Button
                onClick={() => {
                  close();
                  blocker.onAction();
                }}
              >
                {blocker.actionLabel}
              </Button>
            ) : (
              <Button onClick={confirm} loading={publishing}>
                Sí, publicar
              </Button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
