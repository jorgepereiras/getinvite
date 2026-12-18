"use client";

import { Button } from "@/components/ui/button";
import { closeParentDialog, ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, TextInput } from "@/components/ui/field";
import { FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";

/**
 * Eliminar evento (solo owner, RN-16): exige escribir el nombre. El diálogo sigue
 * abierto si hay un error; si todo va bien, la acción redirige a "Mis eventos".
 */
export function DeleteEventAction({
  action,
  eventId,
  eventName,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  eventId: string;
  eventName: string;
}) {
  const { state, formAction, pending, values } = useFormAction(action);
  const errors = state && !state.ok ? state.error.fieldErrors : undefined;

  return (
    <ConfirmDialog
      triggerLabel="Eliminar evento"
      triggerVariant="danger"
      title="¿Eliminar este evento?"
      description={
        <>
          Se eliminarán <strong className="text-ink">{eventName}</strong>, sus invitados, confirmaciones y fotos. Los
          enlaces y códigos QR dejarán de funcionar de inmediato. Esta acción no se puede deshacer. Si quieres
          conservar la lista, expórtala antes desde Invitados.
        </>
      }
    >
      <form action={formAction} className="flex flex-col gap-4">
        {errors ? null : <FormStatus state={state} />}
        <input type="hidden" name="eventId" value={eventId} />
        <Field label="Escribe el nombre del evento para confirmar" errors={errors?.confirmName} required>
          {(control) => (
            <TextInput {...control} name="confirmName" autoComplete="off" defaultValue={values.confirmName ?? ""} />
          )}
        </Field>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={closeParentDialog}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Eliminar definitivamente
          </Button>
        </div>
      </form>
    </ConfirmDialog>
  );
}
