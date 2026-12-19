"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { SUGGESTED_TIMEZONES, splitLocal } from "../domain/datetime";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const selectClass = "h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink";

/**
 * Datos del evento. Una sola acción guarda todos; en el editor se muestran por
 * partes ("date": fecha, zona, nombre y notas · "link": enlace) y el resto viaja oculto.
 */
export function EventGeneralForm({
  part,
  action,
  event,
  slugEditable,
  siteHost,
  allTimezones,
}: {
  part: "date" | "link";
  action: Action;
  event: {
    id: string;
    version: number;
    name: string;
    description: string | null;
    slug: string;
    timezone: string;
    startsAtLocal: string;
  };
  slugEditable: boolean;
  siteHost: string;
  allTimezones: string[];
}) {
  const { state, formAction, pending, values } = useFormAction(action);
  const start = splitLocal(event.startsAtLocal);
  const hiddenErrors = ["timezone", "name", "description"].some((field) => fieldErrorsOf(state, field)?.length);

  if (part === "link" && !slugEditable) {
    return (
      <div className="flex flex-col gap-1">
        <span className="font-semibold text-ink">Enlace de tu invitación</span>
        <span className="break-all text-ink">
          {siteHost}/e/{event.slug}
        </span>
        <span className="text-body-sm text-ink-muted">🔒 Ya no puede cambiar porque la invitación se publicó.</span>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={event.id} />
      <input type="hidden" name="version" value={event.version} />
      {part === "date" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha" errors={fieldErrorsOf(state, "date")} required>
              {(control) => <TextInput {...control} name="date" type="date" defaultValue={values.date ?? start.date} />}
            </Field>
            <Field label="Hora de inicio" errors={fieldErrorsOf(state, "time")} required>
              {(control) => <TextInput {...control} name="time" type="time" defaultValue={values.time ?? start.time} />}
            </Field>
          </div>

          {/* Con un error dentro, se muestra abierto. */}
          <details open={hiddenErrors || undefined} className="border-t border-line pt-2">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">Más opciones</summary>
            <div className="flex flex-col gap-5 pt-2">
              <Field label="Zona horaria" errors={fieldErrorsOf(state, "timezone")} required>
                {(control) => (
                  <select {...control} name="timezone" defaultValue={values.timezone ?? event.timezone} className={selectClass}>
                    <optgroup label="México">
                      {SUGGESTED_TIMEZONES.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Otras zonas">
                      {allTimezones.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone.replace(/_/g, " ")}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                )}
              </Field>

              <Field label="Nombre del evento" hint="Solo lo ves tú y tu equipo." errors={fieldErrorsOf(state, "name")} required>
                {(control) => <TextInput {...control} name="name" maxLength={100} defaultValue={values.name ?? event.name} />}
              </Field>

              <Field label="Descripción interna" hint="Notas para tu equipo. Tus invitados no la verán." errors={fieldErrorsOf(state, "description")}>
                {(control) => (
                  <textarea
                    {...control}
                    name="description"
                    maxLength={500}
                    rows={3}
                    defaultValue={values.description ?? event.description ?? ""}
                    className="w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-body text-ink"
                  />
                )}
              </Field>
            </div>
          </details>
          {slugEditable ? <input type="hidden" name="slug" value={event.slug} /> : null}
        </>
      ) : (
        <>
          <input type="hidden" name="name" value={event.name} />
          <input type="hidden" name="date" value={start.date} />
          <input type="hidden" name="time" value={start.time} />
          <input type="hidden" name="timezone" value={event.timezone} />
          <input type="hidden" name="description" value={event.description ?? ""} />
          <Field
            label="Enlace de tu invitación"
            hint={`${siteHost}/e/… · Solo puede cambiar mientras el evento esté en borrador.`}
            errors={fieldErrorsOf(state, "slug")}
            required
          >
            {(control) => (
              <TextInput {...control} name="slug" maxLength={60} autoCapitalize="none" spellCheck={false} defaultValue={values.slug ?? event.slug} />
            )}
          </Field>
        </>
      )}

      <Button type="submit" loading={pending} className="self-start">
        Guardar cambios
      </Button>
    </form>
  );
}

/** P-15 · Confirmaciones: fecha límite (RN-55), campos opcionales (S-06) y confirmación abierta (F-13). */
export function RsvpDeadlineForm({
  action,
  event,
}: {
  action: Action;
  event: {
    id: string;
    version: number;
    rsvpDeadlineLocal: string | null;
    timezoneLabel: string;
    rsvpAskMessage: boolean;
    rsvpAskDietary: boolean;
    openRsvpEnabled: boolean;
    openRsvpMaxAttendees: number;
  };
}) {
  const { state, formAction, pending, values } = useFormAction(action);
  const submitted = values.deadlineTime !== undefined;
  const current = event.rsvpDeadlineLocal ? splitLocal(event.rsvpDeadlineLocal) : { date: "", time: "" };

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={event.id} />
      <input type="hidden" name="version" value={event.version} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha límite" errors={fieldErrorsOf(state, "deadlineDate")}>
          {(control) => <TextInput {...control} name="deadlineDate" type="date" defaultValue={values.deadlineDate ?? current.date} />}
        </Field>
        <Field label="Hora límite" hint={`Hora de ${event.timezoneLabel}`} errors={fieldErrorsOf(state, "deadlineTime")}>
          {(control) => <TextInput {...control} name="deadlineTime" type="time" defaultValue={values.deadlineTime ?? (current.time || "23:59")} />}
        </Field>
      </div>
      <p className="text-body-sm text-ink-muted">
        Después de esta fecha tus invitados ya no podrán confirmar; tú sí podrás registrar respuestas.
        Si eliges una fecha que ya pasó, la confirmación se cerrará de inmediato.
      </p>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-body-sm font-semibold text-ink">Al confirmar, pedir también (opcional)</legend>
        <label className="inline-flex min-h-11 items-center gap-2 text-body text-ink">
          <input type="checkbox" name="askMessage" defaultChecked={submitted ? values.askMessage === "on" : event.rsvpAskMessage} className="size-5 accent-primary" />
          Un mensaje para ustedes
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-body text-ink">
          <input type="checkbox" name="askDietary" defaultChecked={submitted ? values.askDietary === "on" : event.rsvpAskDietary} className="size-5 accent-primary" />
          Restricciones alimentarias de cada asistente
        </label>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-body-sm font-semibold text-ink">Confirmación abierta</legend>
        <label className="inline-flex min-h-11 items-center gap-2 text-body text-ink">
          <input type="checkbox" name="openRsvp" defaultChecked={submitted ? values.openRsvp === "on" : event.openRsvpEnabled} className="size-5 accent-primary" />
          Permitir confirmar desde el enlace general
        </label>
        <p className="text-body-sm text-ink-muted">
          Quien abra el enlace general sin tener uno personal podrá enviar su nombre y cuántas personas asistirán. Las respuestas no
          cuentan como confirmadas hasta que las apruebes en Confirmaciones → Por revisar.
        </p>
        <Field label="Máximo de personas por respuesta" errors={fieldErrorsOf(state, "openRsvpMax")} className="max-w-60">
          {(control) => (
            <select
              {...control}
              name="openRsvpMax"
              defaultValue={values.openRsvpMax ?? String(event.openRsvpMaxAttendees)}
              className="h-11 rounded-md border border-line-strong bg-surface px-3 text-body text-ink"
            >
              {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          )}
        </Field>
      </fieldset>
      <Button type="submit" loading={pending} className="self-start">
        Guardar confirmaciones
      </Button>
    </form>
  );
}
