import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { createEvent } from "@/features/events/actions";
import { CreateEventWizard } from "@/features/events/components/create-event-wizard";
import { SUGGESTED_TIMEZONES } from "@/features/events/domain/datetime";
import { requireOrganizationAccess } from "@/features/organizations/data/queries";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Nuevo evento" };

export default function NewEventPage({ params }: PageProps<"/app/[orgId]/events/new">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-6 lg:py-12">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <NewEvent params={params} />
      </Suspense>
    </div>
  );
}

async function NewEvent({ params }: Pick<PageProps<"/app/[orgId]/events/new">, "params">) {
  const { orgId } = await params;
  // ADR-032: los eventos los crea solo el superadmin (modo soporte); los clientes reciben 404.
  const access = await requireOrganizationAccess(orgId, ["owner", "editor"]);
  if (!access.supportMode) notFound();
  const suggested = new Set(SUGGESTED_TIMEZONES.map((zone) => zone.id));
  const allTimezones = Intl.supportedValuesOf("timeZone").filter((zone) => !suggested.has(zone));

  return (
    <>
      <Link
        href={`/app/${access.id}`}
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon />
        Mis eventos
      </Link>
      <CreateEventWizard
        action={createEvent.bind(null, access.id)}
        siteHost={publicEnv.siteUrl.host}
        allTimezones={allTimezones}
      />
    </>
  );
}
