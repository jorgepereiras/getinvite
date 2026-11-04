"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { type ActionResult } from "@/lib/errors/action-result";
import { type GuestDTO, type RsvpHistoryEntry } from "../data";

type Status = "pending" | "attending" | "declined";
type Companion = { key: string; fullName: string; dietaryNotes: string };

const SOURCE_LABELS: Record<RsvpHistoryEntry["source"], string> = {
  guest: "Invitado",
  organizer: "Organizador",
  open_rsvp: "Confirmación abierta",
};
const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });
const inputClass = "h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink";

/**
 * Registrar o corregir la respuesta del grupo (RN-52): el organizador puede
 * hacerlo también después de la fecha límite; queda en el historial con su usuario.
 */
export function OrganizerRsvp({
  eventId,
  groupId,
  passes,
  guests,
  history,
  canEdit,
  action,
}: {
  eventId: string;
  groupId: string;
  passes: number;
  guests: GuestDTO[];
  history: RsvpHistoryEntry[];
  canEdit: boolean;
  action: (input: unknown) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const named = guests.filter((guest) => guest.kind === "named");
  const [editing, setEditing] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, Status>>(Object.fromEntries(named.map((guest) => [guest.id, guest.rsvpStatus])));
  const [dietary, setDietary] = useState<Record<string, string>>(Object.fromEntries(named.map((guest) => [guest.id, guest.dietaryNotes ?? ""])));
  const [companions, setCompanions] = useState<Companion[]>(
    guests.filter((guest) => guest.kind === "companion").map((guest) => ({ key: guest.id, fullName: guest.fullName, dietaryNotes: guest.dietaryNotes ?? "" })),
  );
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const lastMessage = history.find((entry) => entry.message)?.message ?? null;
  const free = passes - named.filter((guest) => statuses[guest.id] === "attending").length - companions.length;

  return (
    <div className="flex flex-col gap-4">
      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}
      {lastMessage ? (
        <blockquote className="rounded-md bg-surface-sunken px-4 py-3 text-body-sm text-ink">
          <span className="block text-caption font-semibold text-ink-muted">Mensaje del grupo</span>“{lastMessage}”
        </blockquote>
      ) : null}

      {editing ? (
        <form
          className="flex flex-col gap-4 rounded-lg border border-dashed border-line-strong p-4"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              const result = await action({
                eventId,
                groupId,
                responses: named.map((guest) => ({ guestId: guest.id, status: statuses[guest.id], dietaryNotes: dietary[guest.id] ?? "" })),
                companions: companions.map(({ fullName, dietaryNotes }) => ({ fullName, dietaryNotes })),
                message: "",
              });
              setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
              if (result.ok) {
                setEditing(false);
                router.refresh();
              }
            });
          }}
        >
          {named.map((guest) => (
            <div key={guest.id} className="grid gap-2 sm:grid-cols-[1fr_12rem_1fr] sm:items-center">
              <span className="font-semibold text-ink">{guest.fullName}</span>
              <label>
                <span className="sr-only">Respuesta de {guest.fullName}</span>
                <select
                  className={inputClass}
                  value={statuses[guest.id]}
                  onChange={(event) => setStatuses((current) => ({ ...current, [guest.id]: event.target.value as Status }))}
                >
                  <option value="pending">Pendiente</option>
                  <option value="attending">Asistirá</option>
                  <option value="declined">No asistirá</option>
                </select>
              </label>
              <label>
                <span className="sr-only">Restricciones alimentarias de {guest.fullName}</span>
                <input
                  className={inputClass}
                  placeholder="Restricciones (opcional)"
                  maxLength={200}
                  disabled={statuses[guest.id] !== "attending"}
                  value={dietary[guest.id] ?? ""}
                  onChange={(event) => setDietary((current) => ({ ...current, [guest.id]: event.target.value }))}
                />
              </label>
            </div>
          ))}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-body-sm font-semibold text-ink">Acompañantes</legend>
            {companions.map((companion, index) => (
              <div key={companion.key} className="flex gap-2">
                <input
                  className={inputClass}
                  aria-label={`Nombre del acompañante ${index + 1}`}
                  placeholder="Nombre y apellido"
                  maxLength={100}
                  value={companion.fullName}
                  onChange={(event) => setCompanions((current) => current.map((item) => (item.key === companion.key ? { ...item, fullName: event.target.value } : item)))}
                />
                <Button size="sm" variant="ghost" onClick={() => setCompanions((current) => current.filter((item) => item.key !== companion.key))} aria-label={`Quitar acompañante ${index + 1}`}>
                  Quitar
                </Button>
              </div>
            ))}
            {free > 0 ? (
              <Button size="sm" variant="secondary" className="self-start" onClick={() => setCompanions((current) => [...current, { key: crypto.randomUUID(), fullName: "", dietaryNotes: "" }])}>
                + Acompañante ({free} {free === 1 ? "lugar" : "lugares"})
              </Button>
            ) : (
              <p className="text-caption text-ink-muted">Sin lugares libres.</p>
            )}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={pending}>
              Guardar respuesta
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : canEdit && named.length > 0 ? (
        <Button variant="secondary" className="self-start" onClick={() => setEditing(true)}>
          Registrar respuesta
        </Button>
      ) : null}

      <div className="flex flex-col gap-2">
        <h4 className="text-body-sm font-semibold text-ink">Historial</h4>
        {history.length === 0 ? (
          <p className="text-body-sm text-ink-muted">Aún no hay respuestas.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-body-sm" data-testid="rsvp-history">
            {history.map((entry) => (
              <li key={entry.id} className="text-ink-muted">
                {dateFormat.format(new Date(entry.createdAt))} · <span className="font-semibold text-ink">{SOURCE_LABELS[entry.source]}</span>
                {entry.submittedByEmail ? ` (${entry.submittedByEmail})` : ""} · {entry.attending} asisten, {entry.declined} no
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
