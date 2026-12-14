import type { Metadata } from "next";
import { Suspense } from "react";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { plural } from "@/features/guests/domain/labels";
import { hasRole } from "@/features/organizations/data/queries";
import { ResponseFeed } from "@/features/responses/components/response-feed";
import { getResponseHistory } from "@/features/responses/data";
import {
  ACTIVITY_FILTERS,
  type ActivityFilter,
  buildActivity,
  groupByDay,
  matchesFilter,
  parseActivityFilter,
} from "@/features/responses/domain/activity";
import { logPlatformAccess } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Confirmaciones" };

const PAGE = 50;
const MAX_SHOWN = 2000;

/**
 * P-14 Confirmaciones → Respuestas (UF-A6). Todos los miembros (viewer:
 * lectura). La pestaña "Por revisar" llegará con la confirmación abierta (F-13).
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

  const base = `/app/${access.organization.id}/events/${access.event.id}`;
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
    <section className="flex flex-col gap-5" aria-labelledby="responses-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="responses-title" className="font-display text-display-md font-medium text-ink">
            Confirmaciones
          </h2>
          <p className="text-body-sm text-ink-muted" data-testid="responses-totals">
            {plural(activity.length, "respuesta", "respuestas")} · {plural(respondedGroups, "grupo respondió", "grupos respondieron")}
          </p>
        </div>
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
    </section>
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
