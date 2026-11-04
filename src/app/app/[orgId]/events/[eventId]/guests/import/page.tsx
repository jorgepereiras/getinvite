import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  canEditEvent,
  requireEventAccess,
} from "@/features/events/data/queries";
import {
  commitGuestImport,
  previewGuestImport,
} from "@/features/guests/actions";
import { ImportWizard } from "@/features/guests/components/import-wizard";

export const metadata: Metadata = { title: "Importar invitados" };

/** P-13 Importar CSV (owner/editor; viewer → 404). */
export default function ImportGuestsPage({
  params,
}: PageProps<"/app/[orgId]/events/[eventId]/guests/import">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
      <ImportGuests params={params} />
    </Suspense>
  );
}

async function ImportGuests({
  params,
}: Pick<PageProps<"/app/[orgId]/events/[eventId]/guests/import">, "params">) {
  const { orgId, eventId } = await params;
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  if (!canEditEvent(access))
    return (
      <InlineAlert
        tone="info"
        title="Evento archivado: ya no se pueden importar invitados."
      />
    );
  const org = access.organization.id;

  return (
    <section
      className="flex max-w-3xl flex-col gap-5"
      aria-labelledby="import-title"
    >
      <Link
        href={`/app/${access.organization.id}/events/${access.event.id}/guests`}
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon />
        Invitados
      </Link>
      <h2
        id="import-title"
        className="font-display text-display-md font-medium text-ink"
      >
        Importar invitados desde CSV
      </h2>
      <ImportWizard
        eventId={access.event.id}
        guestsHref={`/app/${org}/events/${access.event.id}/guests`}
        preview={previewGuestImport.bind(null, org)}
        commit={commitGuestImport.bind(null, org)}
      />
    </section>
  );
}
