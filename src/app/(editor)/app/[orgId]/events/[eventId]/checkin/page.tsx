import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SupportBanner } from "@/components/app-shell/support-banner";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { openDoorGroup, registerCheckIn, scanPass, undoCheckIn } from "@/features/check-in/actions";
import { CheckInDesk } from "@/features/check-in/components/check-in-desk";
import { getDoorGroups } from "@/features/check-in/data";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { logPlatformAccess } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Registro de entrada" };

/**
 * P-23 Registro de entrada (MP+4): owner y editor; viewer → 404. A pantalla
 * completa, pensada para el celular de quien recibe en la puerta.
 */
export default function CheckInPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/checkin">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-6 h-96 w-full max-w-xl" />}>
      <CheckIn params={params} />
    </Suspense>
  );
}

async function CheckIn({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/checkin">, "params">) {
  const { orgId, eventId } = await params;
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const { organization, event } = access;
  const org = organization.id;
  const base = `/app/${org}/events/${event.id}`;
  if (!canEditEvent(access)) redirect(base); // Archivado: el resumen lo explica.
  if (organization.supportMode) {
    await logPlatformAccess("support.view_guests", { organizationId: org, entity: "events", entityId: event.id });
  }
  const groups = await getDoorGroups(access);

  return (
    <>
      {organization.supportMode ? <SupportBanner organizationName={organization.name} /> : null}
      <main id="contenido" className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-4 sm:py-8">
        <header className="flex flex-col gap-1">
          <Link href={base} className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline">
            <ArrowLeftIcon />
            Volver al evento
          </Link>
          <h1 className="font-display text-display-md font-medium text-ink">Registro de entrada</h1>
          <p className="text-ink-muted">{event.name}</p>
        </header>
        {groups.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-ink-muted">Primero agrega a tus invitados. El día del evento registrarás aquí su llegada.</p>
            <LinkButton href={`${base}/guests`} variant="primary">
              Ir a Invitados
            </LinkButton>
          </div>
        ) : (
          <CheckInDesk
            eventId={event.id}
            timezone={event.timezone}
            groups={groups}
            actions={{
              scan: scanPass.bind(null, org),
              open: openDoorGroup.bind(null, org),
              register: registerCheckIn.bind(null, org),
              undo: undoCheckIn.bind(null, org),
            }}
          />
        )}
      </main>
    </>
  );
}
