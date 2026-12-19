"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineAlert } from "@/components/ui/inline-alert";
import { nameKey } from "@/features/guests/domain/names";
import { type ActionResult } from "@/lib/errors/action-result";
import { type DoorGroup, doorStatus, overConfirmed } from "../domain/door";
import { QrScanner } from "./qr-scanner";

type DoorAction = (input: unknown) => Promise<ActionResult<DoorGroup>>;
type Method = "qr" | "manual";

const MAX_RESULTS = 20;
const OFFLINE = "Sin conexión. Revisa tu internet e inténtalo de nuevo; no se registrará dos veces.";

/** P-23 Registro de entrada: escanear el pase o buscar por nombre, elegir cuántos entran y registrar. */
export function CheckInDesk({
  eventId,
  timezone,
  groups,
  actions,
}: {
  eventId: string;
  timezone: string;
  groups: DoorGroup[];
  actions: { scan: DoorAction; open: DoorAction; register: DoorAction; undo: DoorAction };
}) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<{ group: DoorGroup; method: Method } | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();

  const entered = groups.reduce((sum, group) => sum + doorStatus(group).entered, 0);
  const attending = groups.reduce((sum, group) => sum + group.attending, 0);

  function run(action: () => Promise<ActionResult<DoorGroup>>, method: Method, onOk?: () => void) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok && result.data) {
          setSelected({ group: result.data, method });
          if (result.message) setMessage({ tone: "success", text: result.message });
          onOk?.();
        } else if (!result.ok) {
          setMessage({ tone: "danger", text: result.error.message });
        }
        router.refresh(); // Totales y lista; incluye lo que registren otros escáneres.
      } catch {
        setMessage({ tone: "danger", text: OFFLINE });
      }
    });
  }

  const startScan = () => {
    setSelected(null);
    setMessage(null);
    setScanning(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-baseline justify-center gap-2 text-ink-muted" data-testid="door-totals">
        Ya entraron <strong className="font-display text-display-lg font-medium text-ink">{entered}</strong> · Confirmados: {attending}
      </p>

      <div aria-live="polite">{message ? <InlineAlert tone={message.tone} title={message.text} /> : null}</div>

      {scanning ? (
        <>
          <QrScanner
            onCode={(code) => {
              setScanning(false);
              run(() => actions.scan({ eventId, code }), "qr");
            }}
          />
          <Button variant="secondary" onClick={() => setScanning(false)}>
            Cancelar
          </Button>
        </>
      ) : (
        <Button onClick={startScan} loading={pending && !selected} className="h-14 text-subtitle">
          {selected ? "Escanear otro pase" : "Escanear pase"}
        </Button>
      )}

      {selected ? (
        <GroupPanel
          // Propone de nuevo la cantidad cuando cambia el grupo o entra alguien.
          key={`${selected.group.id}-${doorStatus(selected.group).entered}`}
          group={selected.group}
          timezone={timezone}
          pending={pending}
          justRegistered={message?.tone === "success"}
          onRegister={(people, submissionId) =>
            run(() => actions.register({ eventId, groupId: selected.group.id, people, method: selected.method, submissionId }), selected.method)
          }
          onUndo={(checkInId) => run(() => actions.undo({ eventId, groupId: selected.group.id, checkInId }), selected.method)}
          onClose={() => {
            setSelected(null);
            setMessage(null);
          }}
        />
      ) : scanning ? null : (
        <GroupSearch
          groups={groups}
          query={query}
          onQuery={setQuery}
          onSelect={(groupId) => run(() => actions.open({ eventId, groupId }), "manual", () => setQuery(""))}
        />
      )}
    </div>
  );
}

function GroupPanel({
  group,
  timezone,
  pending,
  justRegistered,
  onRegister,
  onUndo,
  onClose,
}: {
  group: DoorGroup;
  timezone: string;
  pending: boolean;
  justRegistered: boolean;
  onRegister: (people: number, submissionId: string) => void;
  onUndo: (checkInId: string) => void;
  onClose: () => void;
}) {
  const status = doorStatus(group);
  const [count, setCount] = useState(status.suggested);
  // Mismo id en los reintentos: si la respuesta se perdió, la base no duplica.
  const submission = useRef<{ count: number; id: string } | null>(null);
  const extra = overConfirmed(status, count, group.attending);
  const time = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", timeZone: timezone });

  return (
    <Card className="flex flex-col gap-4" data-testid="door-group">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-display-md font-medium text-ink">{group.name}</h2>
        {group.label ? <Badge>{group.label}</Badge> : null}
      </div>
      {/* Completar el pase no es un problema; volver a presentarlo, sí. */}
      <InlineAlert tone={justRegistered && status.available === 0 ? "success" : status.notice.tone} title={status.notice.text} />
      {group.people.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body text-ink" aria-label="Personas confirmadas">
          {group.people.map((person, index) => (
            <li key={index}>
              {person.name}
              {person.isChild ? <span className="text-ink-muted"> · niño/a</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-body-sm text-ink-muted">
        Pases: {group.passes} · Confirmados: {group.attending} · Ya entraron: {status.entered}
      </p>

      {status.available > 0 ? (
        <div className="flex flex-col gap-3">
          <div role="group" aria-label="¿Cuántas personas entran ahora?" className="flex flex-col gap-2">
            <span className="font-semibold text-ink">¿Cuántas personas entran ahora?</span>
            <div className="flex items-center justify-center gap-5">
              <Button variant="secondary" className="size-14 text-title" aria-label="Una menos" disabled={count <= 1} onClick={() => setCount(count - 1)}>
                −
              </Button>
              <output className="min-w-12 text-center font-display text-display-lg font-medium text-ink" data-testid="door-count">
                {count}
              </output>
              <Button variant="secondary" className="size-14 text-title" aria-label="Una más" disabled={count >= status.available} onClick={() => setCount(count + 1)}>
                +
              </Button>
            </div>
            {extra ? <p className="text-center text-body-sm font-semibold text-warning">{extra}</p> : null}
          </div>
          <Button
            className="h-14 text-subtitle"
            loading={pending}
            onClick={() => {
              if (submission.current?.count !== count) submission.current = { count, id: crypto.randomUUID() };
              onRegister(count, submission.current.id);
            }}
          >
            Registrar entrada de {count}
          </Button>
        </div>
      ) : null}

      {group.entries.length > 0 ? (
        <ul className="flex flex-col gap-1 border-t border-line pt-3" aria-label="Entradas registradas">
          {group.entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 text-body-sm text-ink-muted">
              <span>
                {time.format(new Date(entry.at))} · {entry.people} {entry.people === 1 ? "persona" : "personas"}
              </span>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => onUndo(entry.id)}>
                Deshacer
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button variant="ghost" onClick={onClose}>
        Cerrar
      </Button>
    </Card>
  );
}

function GroupSearch({
  groups,
  query,
  onQuery,
  onSelect,
}: {
  groups: DoorGroup[];
  query: string;
  onQuery: (value: string) => void;
  onSelect: (groupId: string) => void;
}) {
  const index = useMemo(() => groups.map((group) => ({ group, key: nameKey([group.name, ...group.names].join(" | ")) })), [groups]);
  const key = nameKey(useDeferredValue(query));
  const matches = key.length < 2 ? [] : index.filter((item) => item.key.includes(key)).map((item) => item.group);

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold text-ink">O busca por nombre</span>
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Familia o invitado"
          autoComplete="off"
          className="h-13 w-full rounded-md border border-line-strong bg-surface px-4 text-body text-ink placeholder:text-ink-subtle"
        />
      </label>
      {key.length >= 2 && matches.length === 0 ? <p className="text-center text-ink-muted">No hay nadie con ese nombre.</p> : null}
      {matches.length > 0 ? (
        <ul className="flex flex-col gap-2" data-testid="door-results">
          {matches.slice(0, MAX_RESULTS).map((group) => {
            const status = doorStatus(group);
            return (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => onSelect(group.id)}
                  className="flex min-h-14 w-full flex-col items-start gap-0.5 rounded-lg border border-line bg-surface px-4 py-3 text-left hover:border-primary"
                >
                  <span className="font-semibold text-ink">{group.name}</span>
                  <span className="text-body-sm text-ink-muted">{status.notice.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {matches.length > MAX_RESULTS ? <p className="text-center text-body-sm text-ink-muted">Hay más resultados. Escribe el nombre completo.</p> : null}
    </div>
  );
}
