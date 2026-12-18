import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PlusIcon } from "@/components/ui/icons";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyProfile } from "@/features/account/data";
import { EventCard } from "@/features/events/components/event-card";
import { listOrganizationEvents } from "@/features/events/data/queries";
import { requireOrganizationAccess } from "@/features/organizations/data/queries";

export const metadata: Metadata = { title: "Mis eventos" };

/** P-05 Mis eventos. */
export default function OrganizationHomePage({ params, searchParams }: PageProps<"/app/[orgId]">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <Suspense fallback={<HomeSkeleton />}>
        <OrganizationHome params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OrganizationHome({ params, searchParams }: Pick<PageProps<"/app/[orgId]">, "params" | "searchParams">) {
  const { orgId } = await params;
  const access = await requireOrganizationAccess(orgId);
  const [profile, events] = await Promise.all([getMyProfile(), listOrganizationEvents(access.id)]);
  const { password, event: eventNotice } = await searchParams;
  const firstName = profile.fullName.split(" ")[0] ?? profile.fullName;
  // ADR-032: los eventos los crea el equipo de getinvite (superadmin en modo soporte).
  const canCreate = access.supportMode === true;
  const active = events.filter((event) => event.status !== "archived");
  const archived = events.filter((event) => event.status === "archived");
  const newEventHref = `/app/${access.id}/events/new`;

  return (
    <>
      {password === "updated" ? <InlineAlert tone="success" title="Tu contraseña se actualizó." /> : null}
      {eventNotice === "deleted" ? <InlineAlert tone="success" title="El evento se eliminó." /> : null}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-label font-semibold tracking-[0.06em] text-ink-muted uppercase">{access.name}</p>
          <h1 className="font-display text-display-lg font-medium text-ink">Hola, {firstName}</h1>
          <p className="text-ink-muted">Tus celebraciones</p>
        </div>
        {canCreate && events.length > 0 ? (
          <LinkButton href={newEventHref} variant="primary">
            <PlusIcon />
            Nuevo evento
          </LinkButton>
        ) : null}
      </header>

      {events.length === 0 ? (
        <EmptyState
          illustration={<RingsIllustration />}
          title={canCreate ? "Esta organización aún no tiene eventos" : "Tu evento está en preparación"}
          description={
            canCreate
              ? "Crea el evento contratado por el cliente."
              : "Cuando el equipo de getinvite dé de alta tu evento, aparecerá aquí para que configures tu invitación."
          }
          action={
            canCreate ? (
              <LinkButton href={newEventHref} variant="primary">
                Crear evento
              </LinkButton>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((event) => (
            <li key={event.id}>
              <EventCard event={event} href={`/app/${access.id}/events/${event.id}`} />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <details className="group">
          <summary className="cursor-pointer text-body font-semibold text-ink-muted">
            Archivados ({archived.length})
          </summary>
          <ul className="mt-5 grid gap-5 opacity-80 sm:grid-cols-2 lg:grid-cols-3">
            {archived.map((event) => (
              <li key={event.id}>
                <EventCard event={event} href={`/app/${access.id}/events/${event.id}`} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  );
}

/** Ilustración de línea (anillos) para el estado vacío. */
function RingsIllustration() {
  return (
    <svg width="96" height="64" viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="36" cy="36" r="20" />
      <circle cx="60" cy="36" r="20" />
      <path d="M60 10l4-6 4 6-4 4z" />
    </svg>
  );
}
