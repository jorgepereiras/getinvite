"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineAlert } from "@/components/ui/inline-alert";
import { type ActionResult } from "@/lib/errors/action-result";
import { type SimilarMatch } from "../domain/review";

export type ReviewItem = {
  id: string;
  fullName: string;
  attending: boolean;
  attendees: number;
  companionNames: string[];
  phoneLabel: string | null;
  message: string | null;
  createdLabel: string;
  similar: SimilarMatch[];
};

type GroupChoice = { id: string; name: string; free: number };
type ReviewAction = (input: unknown) => Promise<ActionResult<{ groupId: string | null }>>;

/**
 * P-14b Por revisar (F-13, RN-60, S-15). Aprobar crea un grupo (pases =
 * asistentes) o vincula a un grupo existente; rechazar pide confirmación.
 * Viewer: solo lectura (sin `action`).
 */
export function OpenRsvpReview({
  items,
  groups,
  eventId,
  guestsHref,
  action,
}: {
  items: ReviewItem[];
  groups: GroupChoice[];
  eventId: string;
  /** Ruta de la lista de invitados; la ficha es `${guestsHref}/{groupId}`. */
  guestsHref: string;
  action?: ReviewAction;
}) {
  return (
    <ul className="flex flex-col gap-3" data-testid="review-list">
      {items.map((item) => (
        <li key={item.id}>
          <ReviewCard item={item} groups={groups} eventId={eventId} guestsHref={guestsHref} action={action} />
        </li>
      ))}
    </ul>
  );
}

function ReviewCard({
  item,
  groups,
  eventId,
  guestsHref,
  action,
}: {
  item: ReviewItem;
  groups: GroupChoice[];
  eventId: string;
  /** Ruta de la lista de invitados; la ficha es `${guestsHref}/{groupId}`. */
  guestsHref: string;
  action?: ReviewAction;
}) {
  const router = useRouter();
  const selectId = useId();
  const [target, setTarget] = useState(item.similar[0]?.groupId ?? "");
  const [linking, setLinking] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (decision: "approve" | "reject", targetGroupId: string | null) => {
    if (!action) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await action({ eventId, submissionId: item.id, decision, targetGroupId });
        if (result.ok) router.refresh();
        else setError(result.error.message);
      } catch {
        setError("No pudimos guardar la revisión. Revisa tu conexión e inténtalo de nuevo.");
      }
    });
  };

  return (
    <Card padding="none" className="flex flex-col gap-3 p-4 sm:p-5" data-testid="review-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-body">
          <span className="font-semibold text-ink">{item.fullName}</span>{" "}
          <span className="text-ink">
            · {item.attending ? `${item.attendees} ${item.attendees === 1 ? "persona" : "personas"} · Asistirá` : "No asistirá"}
          </span>
        </p>
        <span className="text-body-sm text-ink-muted">{item.createdLabel}</span>
      </div>
      {item.companionNames.length ? (
        <p className="text-body-sm text-ink-muted">
          <span className="font-semibold text-ink">Acompañantes:</span> {item.companionNames.join(", ")}
        </p>
      ) : null}
      {item.phoneLabel ? <p className="text-body-sm text-ink-muted">Teléfono: {item.phoneLabel}</p> : null}
      {item.message ? (
        <blockquote className="border-l-2 border-champagne pl-3 text-body whitespace-pre-line text-ink">“{item.message}”</blockquote>
      ) : null}
      {item.similar.length ? (
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          <Badge tone="warning">⚠ Parecido a</Badge>
          {item.similar.map((match) => (
            <Link key={match.groupId} href={`${guestsHref}/${match.groupId}`} className="font-semibold text-primary underline-offset-4 hover:underline">
              {match.personName === match.groupName ? match.groupName : `${match.personName} (${match.groupName})`}
            </Link>
          ))}
        </div>
      ) : null}

      {error ? <InlineAlert tone="danger" title={error} /> : null}

      {action ? (
        linking ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label htmlFor={selectId} className="flex flex-1 flex-col gap-1 text-body-sm font-semibold text-ink">
              Grupo
              <select
                id={selectId}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                className="h-11 rounded-md border border-line-strong bg-surface px-3 text-body font-normal text-ink"
              >
                <option value="" disabled>
                  Elige un grupo
                </option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} · {group.free} {group.free === 1 ? "lugar libre" : "lugares libres"}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <Button size="sm" variant="primary" loading={pending} disabled={!target} onClick={() => run("approve", target)}>
                Agregar al grupo
              </Button>
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => setLinking(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : confirmReject ? (
          <div className="flex flex-col gap-2 rounded-md bg-surface-sunken p-3 sm:flex-row sm:items-center sm:justify-between" role="group" aria-label="Confirmar rechazo">
            <p className="text-body-sm text-ink">¿Rechazar esta respuesta? No se agregará a tus invitados.</p>
            <div className="flex gap-2">
              <Button size="sm" variant="danger" loading={pending} onClick={() => run("reject", null)}>
                Sí, rechazar
              </Button>
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => setConfirmReject(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" loading={pending} onClick={() => run("approve", null)}>
              Aprobar como grupo nuevo
            </Button>
            <Button size="sm" variant="secondary" disabled={pending || groups.length === 0} onClick={() => setLinking(true)}>
              Agregar a un grupo…
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmReject(true)}>
              Rechazar
            </Button>
          </div>
        )
      ) : null}
    </Card>
  );
}
