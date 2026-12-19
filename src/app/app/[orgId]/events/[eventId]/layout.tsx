import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { EventStatusBadge } from "@/features/events/components/event-status-badge";
import { EventTabs } from "@/features/events/components/event-tabs";
import { requireEventAccess } from "@/features/events/data/queries";
import { daysUntil, formatLocal } from "@/features/events/domain/datetime";
import { EVENT_TYPE_LABELS } from "@/features/events/domain/status";
import { hasRole } from "@/features/organizations/data/queries";
import { getTemplate, templateSwatches } from "@/templates/registry";

/** Encabezado del evento (EventCover simplificado) + pestañas. */
export default function EventLayout({ children, params }: LayoutProps<"/app/[orgId]/events/[eventId]">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <Suspense fallback={<HeaderSkeleton />}>
        <EventHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function EventHeader({ params }: Pick<LayoutProps<"/app/[orgId]/events/[eventId]">, "params">) {
  const { orgId, eventId } = await params;
  const { organization, event } = await requireEventAccess(orgId, eventId);
  const days = daysUntil(event.startsAt);
  const template = getTemplate(event.templateId);
  const swatches = template ? templateSwatches(template) : ["#4B2142", "#3A1833", "#C6A15B"];
  const base = `/app/${organization.id}/events/${event.id}`;

  return (
    <>
      <Link
        href={`/app/${organization.id}`}
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon />
        Mis eventos
      </Link>
      <header className="relative overflow-hidden rounded-xl text-white shadow-md">
        <div className="absolute inset-0 flex" aria-hidden="true">
          {swatches.map((color) => (
            <span key={color} className="flex-1" style={{ backgroundColor: color }} />
          ))}
        </div>
        <div className="relative flex flex-col gap-3 bg-gradient-to-t from-ink/80 via-ink/50 to-ink/20 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <EventStatusBadge status={event.status} />
            <span className="rounded-sm bg-white/15 px-2 py-0.5 text-body-sm font-medium">
              {EVENT_TYPE_LABELS[event.type]}
            </span>
          </div>
          <h1 className="font-display text-display-lg font-medium text-balance lg:text-display-xl">{event.name}</h1>
          <p className="text-body first-letter:uppercase">
            {formatLocal(event.startsAtLocal)}
            {days > 0 ? <span className="font-semibold"> · Faltan {days} días</span> : null}
            {days === 0 ? <span className="font-semibold"> · ¡Es hoy!</span> : null}
            {days < 0 ? <span className="font-semibold"> · Realizado</span> : null}
          </p>
        </div>
      </header>
      <EventTabs
        baseHref={base}
        showEditor={hasRole(organization, ["owner", "editor"])}
        showManage={hasRole(organization, ["owner"])}
        previewHref={`/preview/${organization.id}/${event.id}`}
      />
    </>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-44 w-full" />
      <Skeleton className="h-11 w-48" />
    </div>
  );
}
