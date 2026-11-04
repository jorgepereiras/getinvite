"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useFormAction } from "@/components/ui/use-form-action";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import { type GuestDTO } from "../data";
import { GUEST_STATUS, plural } from "../domain/labels";

type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;
type ButtonAction = (input: unknown) => Promise<ActionResult>;

export type GroupGuestsActions = {
  save: FormAction;
  remove: ButtonAction;
  setPrimary: ButtonAction;
  move: ButtonAction;
};

/**
 * Invitados del grupo (P-12): agregar, corregir nombre/niño, invitado principal
 * (opcional, máximo uno), mover a otro grupo y eliminar. Muestra homónimos de
 * otros grupos como aviso (no bloquea).
 */
export function GroupGuests({
  eventId,
  groupId,
  passes,
  guests,
  homonyms,
  otherGroups,
  canEdit,
  actions,
}: {
  eventId: string;
  groupId: string;
  passes: number;
  guests: GuestDTO[];
  homonyms: Record<string, string[]>;
  otherGroups: { id: string; name: string; free: number }[];
  canEdit: boolean;
  actions: GroupGuestsActions;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const free = passes - guests.length;

  const run = (task: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await task();
      setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
      if (result.ok) router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}
      {guests.length === 0 ? (
        <p className="text-body-sm text-ink-muted">Este grupo aún no tiene invitados con nombre. Su nombre de grupo identifica a quién va dirigida la invitación.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
          {guests.map((guest) => (
            <GuestRow
              key={guest.id}
              eventId={eventId}
              groupId={groupId}
              guest={guest}
              homonyms={homonyms[guest.id] ?? []}
              otherGroups={otherGroups}
              canEdit={canEdit}
              pending={pending}
              saveAction={actions.save}
              onPrimary={(primary) => run(() => actions.setPrimary({ eventId, groupId, guestId: primary ? guest.id : null }))}
              onMove={(targetGroupId) => run(() => actions.move({ eventId, guestId: guest.id, targetGroupId }))}
              onDelete={() => {
                const warning = guest.rsvpStatus === "attending" ? " Ya confirmó: los totales cambiarán." : "";
                if (!window.confirm(`¿Eliminar a ${guest.fullName}?${warning}`)) return;
                run(() => actions.remove({ eventId, guestId: guest.id }));
              }}
            />
          ))}
        </ul>
      )}

      <p className="text-body-sm text-ink-muted">
        {free > 0 ? `${plural(free, "acompañante permitido", "acompañantes permitidos")} (pases sin nombre).` : "Todos los pases tienen nombre."}
      </p>

      {canEdit ? (
        free > 0 ? (
          adding ? (
            <div className="rounded-lg border border-dashed border-line-strong p-4">
              <GuestForm eventId={eventId} groupId={groupId} action={actions.save} submitLabel="Agregar invitado" onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
            </div>
          ) : (
            <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
              + Agregar invitado
            </Button>
          )
        ) : (
          <p className="text-body-sm text-ink-muted">Para agregar a alguien más, primero aumenta los pases del grupo.</p>
        )
      ) : null}
    </div>
  );
}

function GuestRow({
  eventId,
  groupId,
  guest,
  homonyms,
  otherGroups,
  canEdit,
  pending,
  saveAction,
  onPrimary,
  onMove,
  onDelete,
}: {
  eventId: string;
  groupId: string;
  guest: GuestDTO;
  homonyms: string[];
  otherGroups: { id: string; name: string; free: number }[];
  canEdit: boolean;
  pending: boolean;
  saveAction: FormAction;
  onPrimary: (primary: boolean) => void;
  onMove: (targetGroupId: string) => void;
  onDelete: () => void;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "move">("view");
  const [target, setTarget] = useState("");
  const status = GUEST_STATUS[guest.rsvpStatus];
  const named = guest.kind === "named";

  if (mode === "edit") {
    return (
      <li className="p-4">
        <GuestForm eventId={eventId} groupId={groupId} guest={guest} action={saveAction} submitLabel="Guardar" onDone={() => setMode("view")} onCancel={() => setMode("view")} />
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink">{guest.fullName}</span>
        {guest.isPrimary ? <Badge tone="primary">★ Principal</Badge> : null}
        {guest.isChild ? <Badge>Niño/a</Badge> : null}
        {!named ? <Badge>Acompañante</Badge> : null}
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      {guest.dietaryNotes ? <p className="text-body-sm text-ink-muted">Restricciones: {guest.dietaryNotes}</p> : null}
      {homonyms.length ? (
        <p className="text-body-sm text-warning">
          ⚠ También hay alguien con este nombre en {homonyms.map((name) => `“${name}”`).join(", ")}. Si es la misma persona, elimínala de un grupo.
        </p>
      ) : null}

      {canEdit && named && mode === "view" ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setMode("edit")} aria-label={`Editar a ${guest.fullName}`}>
            Editar
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => onPrimary(!guest.isPrimary)}>
            {guest.isPrimary ? "Quitar como principal" : "Hacer principal"}
          </Button>
          {otherGroups.length ? (
            <Button size="sm" variant="ghost" onClick={() => setMode("move")} aria-label={`Mover a ${guest.fullName} a otro grupo`}>
              Mover
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" disabled={pending} onClick={onDelete} aria-label={`Eliminar a ${guest.fullName}`}>
            Eliminar
          </Button>
        </div>
      ) : null}

      {mode === "move" ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-body-sm font-semibold text-ink">
            Mover a
            <select value={target} onChange={(event) => setTarget(event.target.value)} className="h-11 rounded-md border border-line-strong bg-surface px-3 text-body font-normal">
              <option value="">Elige un grupo…</option>
              {otherGroups.map((group) => (
                <option key={group.id} value={group.id} disabled={group.free <= 0}>
                  {group.name}
                  {group.free <= 0 ? " (sin pases libres)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <Button size="sm" disabled={!target || pending} onClick={() => onMove(target)}>
              Mover
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("view")}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function GuestForm({
  eventId,
  groupId,
  guest,
  action,
  submitLabel,
  onDone,
  onCancel,
}: {
  eventId: string;
  groupId: string;
  guest?: GuestDTO;
  action: FormAction;
  submitLabel: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const { state, formAction, pending, values } = useFormAction(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.ok) {
      onDone();
      router.refresh();
    }
    return result;
  });

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="groupId" value={groupId} />
      {guest ? <input type="hidden" name="guestId" value={guest.id} /> : null}
      <Field label="Nombre completo" errors={fieldErrorsOf(state, "fullName")} required>
        {(control) => <TextInput {...control} name="fullName" maxLength={100} autoComplete="off" defaultValue={values.fullName ?? guest?.fullName} />}
      </Field>
      <div className="flex flex-wrap gap-5">
        <label className="inline-flex min-h-11 items-center gap-2 text-body text-ink">
          <input type="checkbox" name="isChild" defaultChecked={values.fullName !== undefined ? values.isChild === "on" : guest?.isChild} className="size-5 accent-primary" />
          Es niño/a
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-body text-ink">
          <input type="checkbox" name="isPrimary" defaultChecked={values.fullName !== undefined ? values.isPrimary === "on" : guest?.isPrimary} className="size-5 accent-primary" />
          Invitado principal
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" loading={pending}>
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
