"use client";

import { Button } from "@/components/ui/button";
import { closeParentDialog, ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { allowedActions, type EventStatus, type StatusAction } from "../domain/status";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const LABELS: Record<Exclude<StatusAction, "archive">, string> = {
  publish: "Publicar",
  pause: "Pausar",
  resume: "Reanudar",
};

/** Publicar · Pausar · Reanudar (owner/editor). */
export function PublicationActions({
  action,
  eventId,
  version,
  status,
}: {
  action: Action;
  eventId: string;
  version: number;
  status: EventStatus;
}) {
  const { state, formAction, pending } = useFormAction(action);
  const actions = allowedActions(status).filter((item) => item !== "archive") as Exclude<StatusAction, "archive">[];
  if (actions.length === 0) return null;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="version" value={version} />
      <div className="flex flex-wrap gap-3">
        {actions.map((item) => (
          <Button
            key={item}
            type="submit"
            name="action"
            value={item}
            variant={item === "publish" ? "celebrate" : item === "pause" ? "secondary" : "primary"}
            loading={pending}
          >
            {LABELS[item]}
          </Button>
        ))}
      </div>
    </form>
  );
}

/** Archivar (solo owner): confirmación explícita (RN-13: archivado es definitivo). */
export function ArchiveEventAction({
  action,
  eventId,
  version,
  eventName,
}: {
  action: Action;
  eventId: string;
  version: number;
  eventName: string;
}) {
  const { state, formAction, pending } = useFormAction(action);

  return (
    <div className="flex flex-col gap-3">
      <FormStatus state={state} />
      <ConfirmDialog
        triggerLabel="Archivar evento"
        triggerVariant="danger"
        title="¿Archivar este evento?"
        description={
          <>
            <strong className="text-ink">{eventName}</strong> quedará en solo lectura y su invitación dejará
            de estar disponible para tus invitados. Esta acción no se puede deshacer.
          </>
        }
      >
        <form action={formAction} onSubmit={closeParentDialog} className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="action" value="archive" />
          <Button variant="secondary" onClick={closeParentDialog}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Sí, archivar
          </Button>
        </form>
      </ConfirmDialog>
    </div>
  );
}
