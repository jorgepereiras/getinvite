"use client";

import { Button } from "@/components/ui/button";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";

/** Qué cambió (MP+3). Empezar un aviso nuevo vuelve a poner a todos por avisar. */
export function ChangeNoticeForm({
  eventId,
  current,
  notified,
  action,
}: {
  eventId: string;
  current: string | null;
  notified: number;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const { state, formAction, pending, values } = useFormAction(action);
  const errors = fieldErrorsOf(state, "text") ?? [];
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      <label htmlFor="change-notice" className="text-body font-semibold text-ink">
        ¿Qué cambió?
      </label>
      <textarea
        id="change-notice"
        name="text"
        rows={3}
        maxLength={300}
        defaultValue={values.text ?? current ?? ""}
        placeholder="Por ejemplo: la recepción ahora será a las 8:00 p. m. en el Jardín Las Rosas."
        aria-invalid={errors.length > 0 || undefined}
        aria-describedby="change-notice-help"
        className="w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-body text-ink placeholder:text-ink-subtle aria-invalid:border-danger"
      />
      {errors.map((error) => (
        <p key={error} className="text-body-sm font-medium text-danger">
          {error}
        </p>
      ))}
      <p id="change-notice-help" className="text-body-sm text-ink-muted">
        {notified > 0
          ? "Corrige el texto si solo era un error. Si hubo otro cambio, empieza un aviso nuevo: todos volverán a la lista."
          : "Este texto irá dentro del mensaje. Aquí solo se avisa: la fecha y el lugar se cambian en la invitación."}
      </p>
      <div className="flex flex-wrap gap-2">
        {notified > 0 ? (
          <>
            <Button type="submit" name="intent" value="correct" size="sm" loading={pending}>
              Corregir el texto
            </Button>
            <Button type="submit" name="intent" value="restart" size="sm" variant="secondary">
              Empezar un aviso nuevo
            </Button>
          </>
        ) : (
          <Button type="submit" name="intent" value="restart" size="sm" loading={pending}>
            {current ? "Guardar el texto" : "Preparar el aviso"}
          </Button>
        )}
        {current ? (
          <Button type="submit" name="intent" value="clear" size="sm" variant="ghost">
            Terminar este aviso
          </Button>
        ) : null}
      </div>
    </form>
  );
}
