"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { formatPhone } from "../domain/phone";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export type GroupFormValues = {
  groupId: string;
  name: string;
  passes: number;
  phone: string | null;
  label: string | null;
  notes: string | null;
  namedCount: number;
};

const textareaClass =
  "w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-body text-ink placeholder:text-ink-subtle aria-invalid:border-danger";

/**
 * Alta (sin `group`) o edición de un grupo (UF-A4). Los pases definen el límite:
 * invitados con nombre + acompañantes ≤ pases. La base vuelve a validar todo.
 */
export function GroupForm({
  eventId,
  action,
  group,
  labels,
  onCancelHref,
}: {
  eventId: string;
  action: Action;
  group?: GroupFormValues;
  labels: string[];
  onCancelHref?: string;
}) {
  const { state, formAction, pending, values } = useFormAction(action);
  const creating = !group;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      {group ? <input type="hidden" name="groupId" value={group.groupId} /> : null}

      <Field
        label="Nombre del grupo"
        hint="Lo verán tus invitados en su enlace. Por ejemplo: “Familia Hernández López” o “Andrea Ruiz”."
        errors={fieldErrorsOf(state, "name")}
        required
      >
        {(control) => <TextInput {...control} name="name" maxLength={100} autoComplete="off" defaultValue={values.name ?? group?.name} />}
      </Field>

      <Field
        label="Pases"
        hint={
          group
            ? `Lugares del grupo: invitados con nombre + acompañantes. Ahora hay ${group.namedCount} con nombre.`
            : "Lugares del grupo. Los que no tengan nombre quedan como acompañantes permitidos."
        }
        errors={fieldErrorsOf(state, "passes")}
        required
      >
        {(control) => (
          <TextInput {...control} name="passes" type="number" inputMode="numeric" min={1} max={20} className="sm:w-40" defaultValue={values.passes ?? group?.passes ?? 1} />
        )}
      </Field>

      {creating ? (
        <Field
          label="Invitados con nombre (opcional)"
          hint="Uno por renglón. Después podrás marcar niños y el invitado principal."
          errors={fieldErrorsOf(state, "guests")}
        >
          {(control) => <textarea {...control} name="guests" rows={4} className={textareaClass} defaultValue={values.guests} placeholder={"Roberto Hernández\nLucía López"} />}
        </Field>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Teléfono (opcional)" hint="Para enviar por WhatsApp. 10 dígitos o con +código de país." errors={fieldErrorsOf(state, "phone")}>
          {(control) => (
            <TextInput {...control} name="phone" type="tel" inputMode="tel" autoComplete="off" defaultValue={values.phone ?? (group?.phone ? formatPhone(group.phone) : "")} />
          )}
        </Field>
        <Field label="Etiqueta (opcional)" hint="Por ejemplo: Novia, Novio, Amigos." errors={fieldErrorsOf(state, "label")}>
          {(control) => (
            <>
              <TextInput {...control} name="label" maxLength={40} list="guest-labels" autoComplete="off" defaultValue={values.label ?? group?.label ?? ""} />
              <datalist id="guest-labels">
                {labels.map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      </div>

      <Field label="Notas internas (opcional)" hint="Solo las ven los organizadores; nunca aparecen en la invitación." errors={fieldErrorsOf(state, "notes")}>
        {(control) => <textarea {...control} name="notes" rows={2} maxLength={1000} className={textareaClass} defaultValue={values.notes ?? group?.notes ?? ""} />}
      </Field>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>
          {creating ? "Crear grupo" : "Guardar cambios"}
        </Button>
        {onCancelHref ? (
          <Link href={onCancelHref} className="inline-flex h-11 items-center rounded-md px-5 font-semibold text-ink hover:bg-surface-sunken">
            Cancelar
          </Link>
        ) : null}
      </div>
    </form>
  );
}
