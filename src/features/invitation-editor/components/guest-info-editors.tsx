"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import type { EditorData } from "../data";
import { ItemList, type ListAction, useClosingForm } from "./list-editors";
import { PhotoField, type PhotoLibrary } from "./photo-field";

/** Personas importantes (MP+2): foto, nombre, rol y frase, en el orden que elija el organizador. */
export function PeopleEditor({
  data,
  library,
  saveAction,
  deleteAction,
  reorder,
}: {
  data: EditorData;
  library: PhotoLibrary;
  saveAction: ListAction;
  deleteAction: ListAction;
  reorder: (input: unknown) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [error, setError] = useState<FormState>(null);
  const [, startTransition] = useTransition();
  const eventId = data.access.event.id;
  return (
    <>
      <FormStatus state={error} />
      <ItemList
        items={data.people}
        max={9}
        addLabel="Agregar persona"
        eventId={eventId}
        deleteAction={deleteAction}
        onReorder={(ids) =>
          startTransition(async () => {
            const result = await reorder({ eventId, ids });
            setError(result.ok ? null : result);
            router.refresh();
          })
        }
        renderSummary={(person) => {
          const photo = data.media.find((item) => item.id === person.mediaId);
          return (
            <span className="flex items-center gap-3">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage
                <img src={`${data.mediaBaseUrl}${photo.pathSmall}`} alt="" loading="lazy" className="size-12 shrink-0 rounded-full object-cover" />
              ) : null}
              <span className="min-w-0">
                <strong className="block text-ink">{person.name}</strong>
                {person.role ? <span className="block text-ink-muted">{person.role}</span> : null}
              </span>
            </span>
          );
        }}
        renderForm={(item, done) => <PersonForm item={item} done={done} action={saveAction} library={library} />}
      />
    </>
  );
}

function PersonForm({
  item,
  done,
  action,
  library,
}: {
  item?: EditorData["people"][number];
  done: () => void;
  action: ListAction;
  library: PhotoLibrary;
}) {
  const { state, formAction, pending, values } = useClosingForm(action, done);
  const [uploading, setUploading] = useState(false);
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={library.eventId} />
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      <Field label="Nombre" errors={fieldErrorsOf(state, "name")} required>
        {(c) => <TextInput {...c} name="name" maxLength={80} defaultValue={values.name ?? item?.name} />}
      </Field>
      <Field label="¿Quién es?" errors={fieldErrorsOf(state, "role")}>
        {(c) => <TextInput {...c} name="role" maxLength={60} placeholder="Dama de honor" defaultValue={values.role ?? item?.role ?? ""} />}
      </Field>
      <Field label="Frase corta" errors={fieldErrorsOf(state, "phrase")}>
        {(c) => <TextInput {...c} name="phrase" maxLength={200} placeholder="Opcional" defaultValue={values.phrase ?? item?.phrase ?? ""} />}
      </Field>
      <PhotoField label="Foto de la persona" initial={item?.mediaId ?? null} library={library} onBusy={setUploading} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending} disabled={uploading}>
          Guardar persona
        </Button>
        <Button size="sm" variant="ghost" onClick={done}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Hospedaje (MP+2): hoteles sugeridos. */
export function LodgingEditor({ data, saveAction, deleteAction }: { data: EditorData; saveAction: ListAction; deleteAction: ListAction }) {
  const eventId = data.access.event.id;
  return (
    <ItemList
      items={data.lodgings}
      max={5}
      addLabel="Agregar hotel"
      eventId={eventId}
      deleteAction={deleteAction}
      renderSummary={(hotel) => (
        <>
          <strong className="text-ink">{hotel.name}</strong>
          {hotel.distanceNote || hotel.priceNote ? (
            <span className="block text-ink-muted">{[hotel.distanceNote, hotel.priceNote].filter(Boolean).join(" · ")}</span>
          ) : null}
        </>
      )}
      renderForm={(item, done) => <LodgingForm item={item} done={done} action={saveAction} eventId={eventId} />}
    />
  );
}

type Lodging = EditorData["lodgings"][number];
const LODGING_FIELDS: { name: Exclude<keyof Lodging, "id">; label: string; max: number; placeholder?: string; type?: "url" | "tel" }[] = [
  { name: "name", label: "Nombre del hotel", max: 100 },
  { name: "address", label: "Dirección", max: 300 },
  { name: "distanceNote", label: "Distancia", max: 80, placeholder: "A 10 minutos de la recepción" },
  { name: "priceNote", label: "Precio aproximado", max: 80, placeholder: "Desde $1,400 por noche" },
  { name: "bookingUrl", label: "Enlace para reservar", max: 500, placeholder: "https://…", type: "url" },
  { name: "phone", label: "Teléfono del hotel", max: 30, placeholder: "55 1234 5678", type: "tel" },
  { name: "discountCode", label: "Código de convenio", max: 60, placeholder: "Si el hotel te dio uno" },
];

function LodgingForm({ item, done, action, eventId }: { item?: Lodging; done: () => void; action: ListAction; eventId: string }) {
  const { state, formAction, pending, values } = useClosingForm(action, done);
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      {LODGING_FIELDS.map((field) => (
        <Field key={field.name} label={field.label} errors={fieldErrorsOf(state, field.name)} required={field.name === "name"}>
          {(c) => (
            <TextInput
              {...c}
              name={field.name}
              type={field.type ?? "text"}
              maxLength={field.max}
              placeholder={field.placeholder}
              defaultValue={values[field.name] ?? item?.[field.name] ?? ""}
            />
          )}
        </Field>
      ))}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={pending}>
          Guardar hotel
        </Button>
        <Button size="sm" variant="ghost" onClick={done}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
