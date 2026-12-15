import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { canEditEvent, type EventAccess, requireEventAccess } from "@/features/events/data/queries";
import { nowInZone } from "@/features/events/domain/datetime";
import { getGroupOptions } from "@/features/guests/data";
import { plural } from "@/features/guests/domain/labels";
import { formatPhone } from "@/features/guests/domain/phone";
import { hasRole } from "@/features/organizations/data/queries";
import { reviewOpenRsvp } from "@/features/responses/actions";
import { OpenRsvpReview, type ReviewItem } from "@/features/responses/components/open-rsvp-review";
import { ResponseFeed } from "@/features/responses/components/response-feed";
import { getOpenRsvpSubmissions, getResponseHistory } from "@/features/responses/data";
import {
  ACTIVITY_FILTERS,
  type ActivityFilter,
  buildActivity,
  groupByDay,
  matchesFilter,
  parseActivityFilter,
} from "@/features/responses/domain/activity";
import { findSimilarGroups } from "@/features/responses/domain/review";
import { logPlatformAccess } from "@/lib/auth/platform";
import { cn } from "@/lib/utils/cn";

export const metadata: Metadata = { title: "Confirmaciones" };

const PAGE = 50;
const MAX_SHOWN = 2000;

/**
 * P-14 Confirmaciones (UF-A6): pestañas Respuestas y Por revisar (P-14b,
 * `?tab=review`, F-13). Todos los miembros; viewer solo lectura.
 */
export default function ResponsesPage({ params, searchParams }: PageProps<"/app/[orgId]/events/[eventId]/responses">) {
  return (
    <Suspense fallback={<ResponsesSkeleton />}>
      <Responses params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function parseLimit(value: unknown): number {
  const parsed = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : PAGE;
  return Math.min(Math.max(PAGE, parsed - (parsed % PAGE)), MAX_SHOWN);
}

async function Responses({ params, searchParams }: Pick<PageProps<"/app/[orgId]/events/[eventId]/responses">, "params" | "searchParams">) {
  const { orgId, eventId } = await params;
  const query = await searchParams;
  const access = await requireEventAccess(orgId, eventId);
  if (access.organization.supportMode) {
    await logPlatformAccess("support.view_responses", { organizationId: access.organization.id, entity: "events", entityId: access.event.id });
  }

  const base = `/app/${access.organization.id}/events/${access.event.id}`;
  const submissions = await getOpenRsvpSubmissions(access);
  // La pestaña existe si la confirmación abierta está o estuvo activa.
  const showReview = access.event.openRsvpEnabled || submissions.pending.length > 0 || submissions.reviewed.length > 0;
  const tab = showReview && query.tab === "review" ? "review" : "responses";

  return (
    <section className="flex flex-col gap-5" aria-labelledby="responses-title">
      <h2 id="responses-title" className="font-display text-display-md font-medium text-ink">
        Confirmaciones
      </h2>
      {showReview ? (
        <nav aria-label="Vistas de confirmaciones" className="flex gap-2">
          {(
            [
              { id: "responses", label: "Respuestas", href: `${base}/responses` },
              { id: "review", label: `Por revisar (${submissions.pending.length})`, href: `${base}/responses?tab=review` },
            ] as const
          ).map((item) => (
            <Link
              key={item.id}
              href={item.href}
              aria-current={tab === item.id ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold",
                tab === item.id ? "bg-primary-soft text-primary" : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
      {tab === "review" ? (
        <ReviewTab access={access} base={base} submissions={submissions} />
      ) : (
        <ResponsesTab access={access} base={base} query={query} />
      )}
    </section>
  );
}

async function ResponsesTab({ access, base, query }: { access: EventAccess; base: string; query: Record<string, string | string[] | undefined> }) {
  const filter = parseActivityFilter(query.filtro);
  const limit = parseLimit(query.mostrar);
  const { rows, truncated } = await getResponseHistory(access);
  const activity = buildActivity(rows);
  const counts = Object.fromEntries(
    ACTIVITY_FILTERS.map((item) => [item.id, activity.filter((entry) => matchesFilter(entry, item.id)).length]),
  ) as Record<ActivityFilter, number>;
  const filtered = activity.filter((entry) => matchesFilter(entry, filter));
  const visible = filtered.slice(0, limit);
  const days = groupByDay(visible, access.event.timezone);

  const pageHref = ({ filtro, mostrar }: { filtro?: ActivityFilter; mostrar?: number }) => {
    const search = new URLSearchParams();
    if (filtro && filtro !== "todas") search.set("filtro", filtro);
    if (mostrar) search.set("mostrar", String(mostrar));
    const text = search.toString();
    return `${base}/responses${text ? `?${text}` : ""}`;
  };
  const canExport = hasRole(access.organization, ["owner", "editor"]);
  const respondedGroups = new Set(rows.map((row) => row.groupId)).size;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body-sm text-ink-muted" data-testid="responses-totals">
          {plural(activity.length, "respuesta", "respuestas")} · {plural(respondedGroups, "grupo respondió", "grupos respondieron")}
        </p>
        {canExport && activity.length > 0 ? (
          // Mismo archivo que en Invitados (S-13): incluye estado, restricciones y último mensaje.
          <a href={`${base}/guests/export`} download className={buttonClasses({ variant: "secondary", size: "sm" })}>
            Exportar CSV
          </a>
        ) : null}
      </div>

      {truncated ? (
        <InlineAlert tone="info" title="Se muestran las respuestas más recientes. Exporta el CSV para ver el estado completo de cada invitado." />
      ) : null}

      {activity.length === 0 ? (
        <EmptyState
          title="Aún no hay respuestas"
          description="Comparte tu invitación para empezar a recibirlas. Aquí verás quién confirma, sus mensajes y restricciones alimentarias."
          action={
            <LinkButton href={`${base}/guests`} variant={canEditEvent(access) ? "primary" : "secondary"}>
              Ir a invitados
            </LinkButton>
          }
        />
      ) : (
        <ResponseFeed
          days={days}
          filter={filter}
          counts={counts}
          pageHref={pageHref}
          groupHref={(groupId) => `${base}/guests/${groupId}`}
          shown={visible.length}
          total={filtered.length}
          nextLimit={filtered.length > visible.length && limit < MAX_SHOWN ? limit + PAGE : null}
        />
      )}
    </div>
  );
}

const REVIEWED_LABEL = { approved: "Aprobada", rejected: "Rechazada", pending_review: "Por revisar" } as const;

async function ReviewTab({
  access,
  base,
  submissions,
}: {
  access: EventAccess;
  base: string;
  submissions: Awaited<ReturnType<typeof getOpenRsvpSubmissions>>;
}) {
  const canEdit = canEditEvent(access);
  const groups = await getGroupOptions(access);
  const localLabel = (iso: string) => nowInZone(access.event.timezone, new Date(iso)).replace("T", " · ");
  const items: ReviewItem[] = submissions.pending.map((submission) => ({
    id: submission.id,
    fullName: submission.fullName,
    attending: submission.attending,
    attendees: submission.attendees,
    companionNames: submission.companionNames,
    phoneLabel: submission.phone ? formatPhone(submission.phone) : null,
    message: submission.message,
    createdLabel: localLabel(submission.createdAt),
    similar: findSimilarGroups(submission.fullName, groups),
  }));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-body-sm text-ink-muted">
        Respuestas enviadas desde el enlace general. No cuentan como confirmadas hasta que las apruebes: puedes crear un grupo nuevo o
        agregarlas a un grupo que ya existe.
      </p>
      {!access.event.openRsvpEnabled ? (
        <InlineAlert tone="info" title="La confirmación abierta está desactivada: ya no se reciben respuestas nuevas desde el enlace general." />
      ) : null}
      {items.length === 0 ? (
        <EmptyState title="No hay solicitudes pendientes" description="Cuando alguien confirme desde el enlace general, aparecerá aquí." />
      ) : (
        <OpenRsvpReview
          items={items}
          groups={groups.map((group) => ({ id: group.id, name: group.name, free: group.free }))}
          eventId={access.event.id}
          guestsHref={`${base}/guests`}
          action={canEdit ? reviewOpenRsvp.bind(null, access.organization.id) : undefined}
        />
      )}
      {submissions.reviewed.length ? (
        <details className="rounded-lg border border-line bg-surface p-4">
          <summary className="cursor-pointer font-semibold text-ink">Revisadas recientemente ({submissions.reviewed.length})</summary>
          <ul className="mt-3 flex flex-col gap-2 text-body-sm" data-testid="reviewed-list">
            {submissions.reviewed.map((submission) => (
              <li key={submission.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  {submission.resultingGroupId ? (
                    <Link href={`${base}/guests/${submission.resultingGroupId}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                      {submission.fullName}
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink">{submission.fullName}</span>
                  )}{" "}
                  · {REVIEWED_LABEL[submission.status]}
                </span>
                <span className="text-ink-muted">{submission.reviewedAt ? localLabel(submission.reviewedAt) : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function ResponsesSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-24 w-full" />
      ))}
    </div>
  );
}
