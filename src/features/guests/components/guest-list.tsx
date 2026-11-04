"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WhatsAppButton } from "@/features/sharing/components/share-controls";
import { type ActionResult } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils/cn";
import { type GroupListItem, type GuestListData } from "../data";
import { freePasses, GROUP_STATE, plural } from "../domain/labels";
import { nameKey } from "../domain/names";
import { CopyLinkButton } from "./copy-link-button";

const PAGE = 50;

type Filter = "all" | "no_response" | "partial" | "responded" | "not_sent" | "not_opened";
const FILTERS: { id: Filter; label: string; test: (group: GroupListItem) => boolean }[] = [
  { id: "all", label: "Todos", test: () => true },
  { id: "no_response", label: "Sin respuesta", test: (group) => group.rsvpState === "no_response" },
  { id: "partial", label: "Parciales", test: (group) => group.rsvpState === "partial" },
  { id: "responded", label: "Respondieron", test: (group) => group.rsvpState === "responded" },
  { id: "not_sent", label: "Por enviar", test: (group) => !group.sentAt },
  { id: "not_opened", label: "Sin abrir", test: (group) => !group.firstOpenedAt },
];

/**
 * P-11 Lista de grupos: búsqueda por grupo o invitado (sin acentos ni
 * mayúsculas), filtros con conteo y "Cargar más" de 50 en 50. Los datos del
 * evento ya están en memoria (≤ 1000 pases), por lo que filtrar es inmediato.
 */
export function GuestList({
  data,
  baseHref,
  initialFilter,
  markSent,
}: {
  data: GuestListData;
  baseHref: string;
  initialFilter?: string;
  /** Solo owner/editor: marcar como enviado al abrir WhatsApp (RN-68). */
  markSent?: (input: unknown) => Promise<ActionResult>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(FILTERS.some((item) => item.id === initialFilter) ? (initialFilter as Filter) : "all");
  const [label, setLabel] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const searchIndex = useMemo(
    () => new Map(data.groups.map((group) => [group.id, nameKey([group.name, group.label ?? "", ...group.guests.map((guest) => guest.fullName)].join(" | "))])),
    [data.groups],
  );

  const base = useMemo(() => {
    const key = nameKey(deferredQuery);
    return data.groups.filter((group) => (!key || searchIndex.get(group.id)?.includes(key)) && (!label || group.label === label));
  }, [data.groups, deferredQuery, label, searchIndex]);
  const active = FILTERS.find((item) => item.id === filter) ?? FILTERS[0]!;
  const visible = base.filter(active.test);
  const filtersApplied = Boolean(query || label || filter !== "all");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Buscar por grupo o invitado</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(PAGE);
            }}
            placeholder="Buscar por grupo o invitado"
            className="h-12 w-full rounded-md border border-line-strong bg-surface px-4 text-body text-ink placeholder:text-ink-subtle"
          />
        </label>
        {data.labels.length ? (
          <label className="sm:w-56">
            <span className="sr-only">Filtrar por etiqueta</span>
            <select
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                setLimit(PAGE);
              }}
              className="h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink"
            >
              <option value="">Todas las etiquetas</option>
              {data.labels.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div role="group" aria-label="Filtrar por estado" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((item) => {
          const count = base.filter(item.test).length;
          const selected = item.id === filter;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setFilter(item.id);
                setLimit(PAGE);
              }}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-body-sm font-semibold whitespace-nowrap",
                selected ? "border-primary bg-primary text-white" : "border-line-strong bg-surface text-ink hover:bg-paper",
              )}
            >
              {item.label} <span className={selected ? "text-white/80" : "text-ink-muted"}>{count}</span>
            </button>
          );
        })}
      </div>

      <p className="text-body-sm text-ink-muted" aria-live="polite">
        {filtersApplied ? `${plural(visible.length, "grupo coincide", "grupos coinciden")}` : null}
      </p>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
          <p className="font-semibold text-ink">Ningún grupo coincide</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setQuery("");
              setLabel("");
              setFilter("all");
            }}
          >
            Limpiar filtros
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.slice(0, limit).map((group) => (
            <GroupCard key={group.id} group={group} href={`${baseHref}/${group.id}`} markSent={markSent} eventId={data.eventId} />
          ))}
        </ul>
      )}

      {visible.length > limit ? (
        <Button variant="secondary" className="self-center" onClick={() => setLimit((current) => current + PAGE)}>
          Cargar más ({visible.length - limit} restantes)
        </Button>
      ) : null}
    </div>
  );
}

function GroupCard({
  group,
  href,
  markSent,
  eventId,
}: {
  group: GroupListItem;
  href: string;
  markSent?: (input: unknown) => Promise<ActionResult>;
  eventId: string;
}) {
  const state = GROUP_STATE[group.rsvpState];
  const named = group.guests.filter((guest) => guest.kind === "named");
  const free = freePasses(group);
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href} className="text-subtitle font-semibold text-ink underline-offset-4 hover:text-primary hover:underline">
            {group.name}
          </Link>
          {group.label ? <Badge>{group.label}</Badge> : null}
          <Badge tone={state.tone}>{state.label}</Badge>
        </div>
        <p className="text-body-sm text-ink-muted">
          {plural(group.passes, "pase", "pases")} · {group.attendingTotal} confirmados
          {free > 0 ? ` · ${plural(free, "acompañante permitido", "acompañantes permitidos")}` : ""}
        </p>
        {named.length ? (
          <p className="truncate text-body-sm text-ink">
            {named.map((guest) => `${guest.isPrimary ? "★ " : ""}${guest.fullName}`).join(" · ")}
          </p>
        ) : (
          <p className="text-body-sm text-ink-muted">Sin invitados con nombre</p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {markSent ? (
          <WhatsAppButton
            href={group.whatsappUrl}
            ariaLabel={`Enviar por WhatsApp a ${group.name}`}
            markSent={() => markSent({ eventId, groupId: group.id, sent: true })}
          />
        ) : null}
        <CopyLinkButton link={group.link} groupName={group.name} />
        <Link
          href={href}
          className="inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-surface-sunken"
          aria-label={`Ver ${group.name}`}
        >
          Ver
        </Link>
      </div>
    </li>
  );
}
