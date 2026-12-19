"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { MapPinIcon } from "@/components/ui/icons";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { type EventLocationDTO } from "../data/queries";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const MAX_LOCATIONS = 5;

/** Campo para elegir la foto (lo aporta el editor, que conoce la biblioteca del evento). */
type PhotoFieldRender = (mediaId: string | null, onBusy: (busy: boolean) => void) => ReactNode;

/** Ubicaciones del evento (RN-11: al menos una para publicar; máximo 5). */
export function LocationsManager({
  eventId,
  locations,
  photoField,
  canEdit,
  createAction,
  updateAction,
  deleteAction,
}: {
  eventId: string;
  locations: EventLocationDTO[];
  photoField: PhotoFieldRender;
  canEdit: boolean;
  createAction: Action;
  updateAction: Action;
  deleteAction: Action;
}) {
  const [adding, setAdding] = useState(locations.length === 0);

  return (
    <div className="flex flex-col gap-4">
      {locations.length === 0 && !canEdit ? (
        <p className="text-body-sm text-ink-muted">Aún no hay ubicaciones.</p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {locations.map((location) => (
          <LocationItem
            key={location.id}
            eventId={eventId}
            location={location}
            photoField={photoField}
            canEdit={canEdit}
            updateAction={updateAction}
            deleteAction={deleteAction}
          />
        ))}
      </ul>

      {canEdit && locations.length < MAX_LOCATIONS ? (
        adding ? (
          <div className="rounded-lg border border-dashed border-line-strong p-4">
            <h3 className="mb-4 text-subtitle font-semibold text-ink">Nueva ubicación</h3>
            <LocationForm
              eventId={eventId}
              photoField={photoField}
              action={createAction}
              submitLabel="Agregar ubicación"
              onDone={() => setAdding(false)}
              onCancel={locations.length > 0 ? () => setAdding(false) : undefined}
            />
          </div>
        ) : (
          <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
            + Agregar ubicación
          </Button>
        )
      ) : null}
      {canEdit && locations.length >= MAX_LOCATIONS ? (
        <p className="text-body-sm text-ink-muted">Llegaste al máximo de {MAX_LOCATIONS} ubicaciones.</p>
      ) : null}
    </div>
  );
}

function LocationItem({
  eventId,
  location,
  photoField,
  canEdit,
  updateAction,
  deleteAction,
}: {
  eventId: string;
  location: EventLocationDTO;
  photoField: PhotoFieldRender;
  canEdit: boolean;
  updateAction: Action;
  deleteAction: Action;
}) {
  const [editing, setEditing] = useState(false);
  const { state: deleteState, formAction: deleteFormAction, pending: deleting } = useFormAction(deleteAction);

  if (editing) {
    return (
      <li className="rounded-lg border border-line bg-surface p-4">
        <LocationForm
          eventId={eventId}
          location={location}
          photoField={photoField}
          action={updateAction}
          submitLabel="Guardar ubicación"
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-start">
      <MapPinIcon className="mt-0.5 shrink-0 text-champagne" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {location.kind ? <span className="text-body-sm text-ink-muted">{location.kind === "ceremony" ? "Ceremonia" : "Recepción"}</span> : null}
        <span className="font-semibold text-ink">{location.name}</span>
        <span className="text-body-sm text-ink-muted">{location.address}</span>
        {location.directions ? <span className="text-body-sm text-ink-muted">{location.directions}</span> : null}
        <span className="flex gap-3 text-body-sm">
          {location.mapsUrl ? <span className="text-success">✓ Google Maps</span> : null}
          {location.wazeUrl ? <span className="text-success">✓ Waze</span> : null}
        </span>
        <FormStatus state={deleteState} />
      </div>
      {canEdit ? (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form action={deleteFormAction}>
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="locationId" value={location.id} />
            <Button size="sm" variant="ghost" type="submit" loading={deleting} aria-label={`Eliminar ${location.name}`}>
              Eliminar
            </Button>
          </form>
        </div>
      ) : null}
    </li>
  );
}

function LocationForm({
  eventId,
  location,
  photoField,
  action,
  submitLabel,
  onDone,
  onCancel,
}: {
  eventId: string;
  location?: EventLocationDTO;
  photoField: PhotoFieldRender;
  action: Action;
  submitLabel: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { state, formAction, pending, values } = useFormAction(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.ok) onDone();
    return result;
  });
  const [uploading, setUploading] = useState(false);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      {location ? <input type="hidden" name="locationId" value={location.id} /> : null}
      <Field label="Nombre del lugar" hint="Por ejemplo: “Parroquia de San Juan” o “Jardín Las Rosas”." errors={fieldErrorsOf(state, "name")} required>
        {(control) => <TextInput {...control} name="name" maxLength={100} defaultValue={values.name ?? location?.name} />}
      </Field>
      <Field label="¿Qué será aquí?" errors={fieldErrorsOf(state, "kind")}>
        {(control) => (
          <select
            {...control}
            name="kind"
            defaultValue={values.kind ?? location?.kind ?? ""}
            className="h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink"
          >
            <option value="ceremony">Ceremonia</option>
            <option value="reception">Recepción</option>
            <option value="">Otro</option>
          </select>
        )}
      </Field>
      <Field label="Dirección" errors={fieldErrorsOf(state, "address")} required>
        {(control) => <TextInput {...control} name="address" maxLength={300} autoComplete="street-address" defaultValue={values.address ?? location?.address} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Enlace de Google Maps" errors={fieldErrorsOf(state, "mapsUrl")}>
          {(control) => <TextInput {...control} name="mapsUrl" type="url" inputMode="url" defaultValue={values.mapsUrl ?? location?.mapsUrl ?? ""} />}
        </Field>
        <Field label="Enlace de Waze" errors={fieldErrorsOf(state, "wazeUrl")}>
          {(control) => <TextInput {...control} name="wazeUrl" type="url" inputMode="url" defaultValue={values.wazeUrl ?? location?.wazeUrl ?? ""} />}
        </Field>
      </div>
      <details className="text-body-sm text-ink-muted">
        <summary className="cursor-pointer font-semibold text-primary">¿Cómo obtengo el enlace?</summary>
        <ol className="mt-2 list-decimal pl-5">
          <li>Busca el lugar en Google Maps o Waze.</li>
          <li>Toca “Compartir”.</li>
          <li>Copia el enlace y pégalo aquí.</li>
        </ol>
      </details>
      <Field label="Indicaciones (opcional)" hint="Por ejemplo: “Estacionamiento sobre la calle lateral”." errors={fieldErrorsOf(state, "directions")}>
        {(control) => <TextInput {...control} name="directions" maxLength={500} defaultValue={values.directions ?? location?.directions ?? ""} />}
      </Field>
      {photoField(location?.mediaId ?? null, setUploading)}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending} disabled={uploading}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
      </div>
    </form>
  );
}
