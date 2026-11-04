import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  canEditEvent,
  requireEventAccess,
} from "@/features/events/data/queries";
import { createGroup } from "@/features/guests/actions";
import { GroupForm } from "@/features/guests/components/group-form";
import { getGuestList } from "@/features/guests/data";

export const metadata: Metadata = { title: "Nuevo grupo" };

/** Alta de grupo (owner/editor; viewer → 404). */
export default function NewGroupPage({
  params,
}: PageProps<"/app/[orgId]/events/[eventId]/guests/new">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
      <NewGroup params={params} />
    </Suspense>
  );
}

async function NewGroup({
  params,
}: Pick<PageProps<"/app/[orgId]/events/[eventId]/guests/new">, "params">) {
  const { orgId, eventId } = await params;
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const base = `/app/${access.organization.id}/events/${access.event.id}/guests`;
  if (!canEditEvent(access))
    return (
      <InlineAlert
        tone="info"
        title="Evento archivado: ya no se pueden agregar invitados."
      />
    );
  const { labels } = await getGuestList(access);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/app/${access.organization.id}/events/${access.event.id}/guests`}
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon />
        Invitados
      </Link>
      <Card className="flex max-w-2xl flex-col gap-5">
        <h2 className="font-display text-display-md font-medium text-ink">
          Nuevo grupo
        </h2>
        <GroupForm
          eventId={access.event.id}
          action={createGroup.bind(null, access.organization.id)}
          labels={labels}
          onCancelHref={base}
        />
      </Card>
    </div>
  );
}
