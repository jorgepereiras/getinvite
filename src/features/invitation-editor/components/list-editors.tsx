"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { splitLocal } from "@/features/events/domain/datetime";
import { type FormState } from "@/lib/errors/action-result";
import type { EditorData } from "../data";
import { SmallButton } from "./fields";

export type ListAction = (prev: FormState, formData: FormData) => Promise<FormState>;

type Action = ListAction;

/** Contenedor de lista con formulario de alta/edición en línea. */
export function ItemList<T extends { id: string }>({
  items,
  max,
  addLabel,
  renderSummary,
  renderForm,
  deleteAction,
  eventId,
  onReorder,
}: {
  items: T[];
  max: number;
  addLabel: string;
  renderSummary: (item: T) => React.ReactNode;
  renderForm: (item: T | undefined, done: () => void) => React.ReactNode;
  deleteAction: Action;
  eventId: string;
  /** Si se indica, cada elemento se puede subir y bajar. */
  onReorder?: (ids: string[]) => void;
}) {
  const swap = (from: number, to: number) => {
    const ids = items.map((item) => item.id);
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    onReorder?.(ids);
  };
  const [editing, setEditing] = useState<string | "new" | null>(items.length === 0 ? "new" : null);
  const { state, formAction, pending } = useFormAction(deleteAction);

  return (
    <div className="flex flex-col gap-3 rounded-md border border-line bg-paper p-3">
      <FormStatus state={state} />
      <ul className="flex flex-col gap-2">
        {items.map((item, index) =>
          editing === item.id ? (
            <li key={item.id} className="rounded-md border border-line bg-surface p-3">
              {renderForm(item, () => setEditing(null))}
            </li>
          ) : (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-line bg-surface p-3">
              <div className={`min-w-0 text-body-sm ${onReorder ? "basis-full" : "flex-1"}`}>{renderSummary(item)}</div>
              <div className="flex shrink-0 gap-1.5">
                {onReorder && items.length > 1 ? (
                  <>
                    <SmallButton disabled={index === 0} onClick={() => swap(index, index - 1)} label={`Subir elemento ${index + 1}`}>
                      ↑
                    </SmallButton>
                    <SmallButton disabled={index === items.length - 1} onClick={() => swap(index, index + 1)} label={`Bajar elemento ${index + 1}`}>
                      ↓
                    </SmallButton>
                  </>
                ) : null}
                <Button size="sm" variant="secondary" onClick={() => setEditing(item.id)}>
                  Editar
                </Button>
                <form action={formAction}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="itemId" value={item.id} />
                  <Button size="sm" variant="ghost" type="submit" loading={pending}>
                    Eliminar
                  </Button>
                </form>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className="rounded-md border border-dashed border-line-strong bg-surface p-3">
          {renderForm(undefined, () => setEditing(null))}
        </div>
      ) : items.length < max ? (
        <Button size="sm" variant="secondary" className="self-start" onClick={() => setEditing("new")}>
          + {addLabel}
        </Button>
      ) : (
        <p className="text-caption text-ink-muted">Máximo {max}.</p>
      )}
    </div>
  );
}

export function useClosingForm(action: Action, done: () => void) {
  return useFormAction(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.ok) done();
    return result;
  });
}

// ---------------------------------------------------------------------------
// Programa
// ---------------------------------------------------------------------------
export function ScheduleEditor({
  data,
  saveAction,
  deleteAction,
}: {
  data: EditorData;
  saveAction: Action;
  deleteAction: Action;
}) {
  const eventDate = splitLocal(data.access.event.startsAtLocal).date;
  return (
    <ItemList
      items={data.schedule}
      max={15}
      addLabel="Agregar actividad"
      eventId={data.access.event.id}
      deleteAction={deleteAction}
      renderSummary={(item) => (
        <>
          <strong className="text-ink">{splitLocal(item.startsAtLocal).time} h · {item.title}</strong>
          {item.locationId ? <span className="block text-ink-muted">{data.locations.find((l) => l.id === item.locationId)?.name}</span> : null}
        </>
      )}
      renderForm={(item, done) => <ScheduleForm item={item} done={done} action={saveAction} data={data} eventDate={eventDate} />}
    />
  );
}

function ScheduleForm({
  item,
  done,
  action,
  data,
  eventDate,
}: {
  item: EditorData["schedule"][number] | undefined;
  done: () => void;
  action: Action;
  data: EditorData;
  eventDate: string;
}) {
  const { state, formAction, pending, values } = useClosingForm(action, done);
  const current = item ? splitLocal(item.startsAtLocal) : { date: eventDate, time: "" };
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={data.access.event.id} />
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha" errors={fieldErrorsOf(state, "date")} required>
          {(c) => <TextInput {...c} name="date" type="date" defaultValue={values.date ?? current.date} />}
        </Field>
        <Field label="Hora" errors={fieldErrorsOf(state, "time")} required>
          {(c) => <TextInput {...c} name="time" type="time" defaultValue={values.time ?? current.time} />}
        </Field>
      </div>
      <Field label="Actividad" errors={fieldErrorsOf(state, "title")} required>
        {(c) => <TextInput {...c} name="title" maxLength={100} placeholder="Ceremonia religiosa" defaultValue={values.title ?? item?.title} />}
      </Field>
      <Field label="Descripción (opcional)" errors={fieldErrorsOf(state, "description")}>
        {(c) => <TextInput {...c} name="description" maxLength={300} defaultValue={values.description ?? item?.description ?? ""} />}
      </Field>
      <Field label="Ubicación (opcional)" errors={fieldErrorsOf(state, "locationId")}>
        {(c) => (
          <select {...c} name="locationId" defaultValue={values.locationId ?? item?.locationId ?? ""} className="h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink">
            <option value="">Sin ubicación</option>
            {data.locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending}>
          Guardar actividad
        </Button>
        <Button size="sm" variant="ghost" onClick={done}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Mesas de regalos y cuentas bancarias
// ---------------------------------------------------------------------------
export function GiftEditors({
  data,
  saveRegistry,
  deleteRegistry,
  saveAccount,
  deleteAccount,
}: {
  data: EditorData;
  saveRegistry: Action;
  deleteRegistry: Action;
  saveAccount: Action;
  deleteAccount: Action;
}) {
  const eventId = data.access.event.id;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-body-sm font-semibold text-ink">Mesas de regalos</span>
        <ItemList
          items={data.giftRegistries}
          max={10}
          addLabel="Agregar mesa de regalos"
          eventId={eventId}
          deleteAction={deleteRegistry}
          renderSummary={(item) => (
            <>
              <strong className="text-ink">{item.name}</strong>
              <span className="block truncate text-ink-muted">{item.url}</span>
            </>
          )}
          renderForm={(item, done) => <RegistryForm item={item} done={done} action={saveRegistry} eventId={eventId} />}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-body-sm font-semibold text-ink">Datos bancarios</span>
        <p className="text-caption text-ink-muted">
          🔒 Solo se mostrarán en los enlaces personales de tus invitados, nunca en el enlace general.
        </p>
        <ItemList
          items={data.bankAccounts}
          max={3}
          addLabel="Agregar cuenta"
          eventId={eventId}
          deleteAction={deleteAccount}
          renderSummary={(item) => (
            <>
              <strong className="text-ink">{item.bankName} · {item.holderName}</strong>
              <span className="block text-ink-muted">{item.clabe ? `CLABE ••••${item.clabe.slice(-4)}` : `Cuenta ••••${item.accountNumber?.slice(-4)}`}</span>
            </>
          )}
          renderForm={(item, done) => <AccountForm item={item} done={done} action={saveAccount} eventId={eventId} />}
        />
      </div>
    </div>
  );
}

function RegistryForm({ item, done, action, eventId }: { item?: EditorData["giftRegistries"][number]; done: () => void; action: Action; eventId: string }) {
  const { state, formAction, pending, values } = useClosingForm(action, done);
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      <Field label="Tienda o mesa" errors={fieldErrorsOf(state, "name")} required>
        {(c) => <TextInput {...c} name="name" maxLength={80} placeholder="Liverpool" defaultValue={values.name ?? item?.name} />}
      </Field>
      <Field label="Enlace (https://…)" errors={fieldErrorsOf(state, "url")} required>
        {(c) => <TextInput {...c} name="url" type="url" inputMode="url" maxLength={500} defaultValue={values.url ?? item?.url} />}
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending}>Guardar</Button>
        <Button size="sm" variant="ghost" onClick={done}>Cancelar</Button>
      </div>
    </form>
  );
}

function AccountForm({ item, done, action, eventId }: { item?: EditorData["bankAccounts"][number]; done: () => void; action: Action; eventId: string }) {
  const { state, formAction, pending, values } = useClosingForm(action, done);
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      <Field label="Titular" errors={fieldErrorsOf(state, "holderName")} required>
        {(c) => <TextInput {...c} name="holderName" maxLength={100} defaultValue={values.holderName ?? item?.holderName} />}
      </Field>
      <Field label="Banco" errors={fieldErrorsOf(state, "bankName")} required>
        {(c) => <TextInput {...c} name="bankName" maxLength={60} defaultValue={values.bankName ?? item?.bankName} />}
      </Field>
      <Field label="CLABE (18 dígitos)" errors={fieldErrorsOf(state, "clabe")}>
        {(c) => <TextInput {...c} name="clabe" inputMode="numeric" maxLength={22} defaultValue={values.clabe ?? item?.clabe ?? ""} />}
      </Field>
      <Field label="o número de cuenta" errors={fieldErrorsOf(state, "accountNumber")}>
        {(c) => <TextInput {...c} name="accountNumber" inputMode="numeric" maxLength={34} defaultValue={values.accountNumber ?? item?.accountNumber ?? ""} />}
      </Field>
      <Field label="Nota (opcional)" errors={fieldErrorsOf(state, "notes")}>
        {(c) => <TextInput {...c} name="notes" maxLength={200} defaultValue={values.notes ?? item?.notes ?? ""} />}
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending}>Guardar</Button>
        <Button size="sm" variant="ghost" onClick={done}>Cancelar</Button>
      </div>
    </form>
  );
}
