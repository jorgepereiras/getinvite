"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { type ActionResult } from "@/lib/errors/action-result";
import { type MessageKind } from "../domain/whatsapp";
import { WhatsAppButton } from "./share-controls";

export type MessageRow = { id: string; name: string; href: string; note: string; url: string };

const PAGE = 50;
const VERB: Record<MessageKind, string> = {
  invitation: "Enviar invitación a",
  reminder: "Enviar recordatorio a",
  change: "Avisar del cambio a",
};

/**
 * Grupos a los que les toca un mensaje y grupos ya atendidos. Al abrir WhatsApp
 * el grupo pasa a la segunda lista (sin garantía de entrega, RN-68).
 */
export function MessageList({
  kind,
  eventId,
  todo,
  done,
  doneTitle,
  emptyText,
  mark,
}: {
  kind: MessageKind;
  eventId: string;
  todo: MessageRow[];
  done: MessageRow[];
  doneTitle: string;
  emptyText: string;
  mark: (input: unknown) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = async (groupId: string, sent: boolean) => {
    const result = await mark({ eventId, groupId, kind, sent });
    setError(result.ok ? null : result.error.message);
    return result;
  };

  return (
    <div className="flex flex-col gap-6">
      {error ? <InlineAlert tone="danger" title={error} /> : null}
      <section aria-labelledby="todo-title" className="flex flex-col gap-3">
        <h3 id="todo-title" className="text-title font-semibold text-ink" aria-live="polite">
          Por enviar ({todo.length})
        </h3>
        {todo.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong bg-surface px-6 py-8 text-center text-ink-muted">{emptyText}</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="message-todo">
            {todo.slice(0, limit).map((row) => (
              <Row key={row.id} row={row}>
                <WhatsAppButton href={row.url} ariaLabel={`${VERB[kind]} ${row.name}`} markSent={() => send(row.id, true)} size="md" />
              </Row>
            ))}
          </ul>
        )}
        {todo.length > limit ? (
          <Button variant="secondary" className="self-center" onClick={() => setLimit((current) => current + PAGE)}>
            Cargar más ({todo.length - limit} restantes)
          </Button>
        ) : null}
      </section>

      {done.length > 0 ? (
        <details className="rounded-lg border border-line bg-surface p-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">
            {doneTitle} ({done.length})
          </summary>
          <ul className="flex flex-col gap-2 pt-3" data-testid="message-done">
            {done.map((row) => (
              <Row key={row.id} row={row}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  aria-label={`Marcar como no enviado a ${row.name}`}
                  onClick={() =>
                    startTransition(async () => {
                      if ((await send(row.id, false)).ok) router.refresh();
                    })
                  }
                >
                  No lo envié
                </Button>
                <WhatsAppButton href={row.url} label="Enviar otra vez" ariaLabel={`${VERB[kind]} ${row.name} otra vez`} markSent={() => send(row.id, true)} />
              </Row>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function Row({ row, children }: { row: MessageRow; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="min-w-0 flex-1 basis-48">
        <Link href={row.href} className="font-semibold text-ink underline-offset-4 hover:text-primary hover:underline">
          {row.name}
        </Link>
        {row.note ? <p className="text-body-sm text-ink-muted">{row.note}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}
