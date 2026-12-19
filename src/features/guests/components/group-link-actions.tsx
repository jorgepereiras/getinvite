"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { closeParentDialog, ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormStatus } from "@/components/ui/form-status";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useFormAction } from "@/components/ui/use-form-action";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import { CopyLinkButton } from "./copy-link-button";

/** Enlace personalizado del grupo (F-10): copiar y regenerar (RN-43). */
export function GroupLinkPanel({
  eventId,
  groupId,
  groupName,
  link,
  canEdit,
  regenerate,
}: {
  eventId: string;
  groupId: string;
  groupName: string;
  link: string;
  canEdit: boolean;
  regenerate: (input: unknown) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md bg-surface-sunken px-3 py-2 font-mono text-body-sm break-all text-ink" data-testid="group-link">
        {link}
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyLinkButton link={link} groupName={groupName} variant="primary" />
        {canEdit ? (
          <Button size="sm" variant="ghost" onClick={() => dialog.current?.showModal()}>
            Regenerar enlace
          </Button>
        ) : null}
      </div>
      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}
      <p className="text-caption text-ink-muted">La página de este enlace se activa cuando publiques la invitación.</p>

      <dialog
        ref={dialog}
        aria-labelledby="regenerate-title"
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg border border-line bg-surface p-0 text-ink shadow-lg backdrop:bg-ink/40"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id="regenerate-title" className="font-display text-display-md font-medium">
            ¿Regenerar el enlace?
          </h2>
          <p className="text-ink-muted">El enlace y el pase de acceso anteriores dejarán de funcionar de inmediato. Las respuestas del grupo se conservan.</p>
          <div className="flex flex-wrap gap-3">
            <Button
              loading={pending}
              onClick={(event) => {
                const button = event.currentTarget;
                startTransition(async () => {
                  const result = await regenerate({ eventId, groupId });
                  setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
                  button.closest("dialog")?.close();
                  if (result.ok) router.refresh();
                });
              }}
            >
              Regenerar
            </Button>
            <Button variant="ghost" onClick={closeParentDialog}>
              Cancelar
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

/** Eliminar grupo con confirmación explícita (F-09: su enlace deja de funcionar). */
export function DeleteGroupAction({
  eventId,
  groupId,
  groupName,
  attending,
  action,
}: {
  eventId: string;
  groupId: string;
  groupName: string;
  attending: number;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const { state, formAction, pending } = useFormAction(action);
  return (
    <ConfirmDialog
      triggerLabel="Eliminar grupo"
      triggerVariant="ghost"
      title={`¿Eliminar “${groupName}”?`}
      description={
        <>
          Se eliminarán sus invitados y su enlace dejará de funcionar.
          {attending > 0 ? ` Tiene ${attending} confirmados: los totales cambiarán.` : ""} Esta acción no se puede deshacer.
        </>
      }
    >
      <form action={formAction} className="flex flex-col gap-3">
        <FormStatus state={state} />
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="groupId" value={groupId} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="danger" loading={pending}>
            Eliminar grupo
          </Button>
          <Button variant="ghost" onClick={closeParentDialog}>
            Cancelar
          </Button>
        </div>
      </form>
    </ConfirmDialog>
  );
}
