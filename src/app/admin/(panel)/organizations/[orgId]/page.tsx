import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_LABELS } from "@/features/events/domain/status";
import { ROLE_LABELS } from "@/features/organizations/schemas";
import { createClientEvent, openSupportMode, resetClientPassword, setEventSubscription } from "@/features/platform-admin/actions";
import { AuditTable } from "@/features/platform-admin/components/audit-table";
import { AddEventForm, ResetPasswordButton } from "@/features/platform-admin/components/client-forms";
import { SubscriptionPanel, type SubscriptionView } from "@/features/platform-admin/components/subscription-panel";
import { defaultSubscriptionEnd, subscriptionStatus } from "@/features/platform-admin/domain/subscription";
import { adminDate, PageTitle, Table } from "@/features/platform-admin/components/ui";
import { type AdminOrganizationDetail, getOrganizationDetail, listAuditLog } from "@/features/platform-admin/data";
import { logPlatformAccess, requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Organización" };

export default function AdminOrganizationPage({ params }: PageProps<"/admin/organizations/[orgId]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: Pick<PageProps<"/admin/organizations/[orgId]">, "params">) {
  // El layout y la página se renderizan en paralelo: cada página verifica por su cuenta.
  await requirePlatformAdmin();
  const { orgId } = await params;
  if (!z.uuid().safeParse(orgId).success) notFound();
  const org = await getOrganizationDetail(orgId);
  if (!org) notFound();
  await logPlatformAccess("admin.view_organization", { organizationId: org.id });
  const audit = await listAuditLog({ organizationId: org.id, limit: 20 });

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/organizations" className="self-start text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
        ← Organizaciones
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageTitle title={org.name} subtitle={`Alta: ${adminDate.format(new Date(org.createdAt))}`} />
        <form action={openSupportMode}>
          <input type="hidden" name="organizationId" value={org.id} />
          <Button type="submit" variant="primary">
            Abrir en modo soporte
          </Button>
        </form>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-title font-semibold text-ink">Miembros</h2>
        <Table head={["Nombre", "Correo", "Rol", "Acceso"]} empty={org.members.length === 0}>
          {org.members.map((member) => (
            <tr key={member.userId}>
              <td className="px-3 py-2">{member.fullName}</td>
              <td className="px-3 py-2">{member.email}</td>
              <td className="px-3 py-2">{ROLE_LABELS[member.role]}</td>
              <td className="px-3 py-2">
                <ResetPasswordButton userId={member.userId} email={member.email} action={resetClientPassword} />
              </td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title font-semibold text-ink">Eventos y suscripciones</h2>
        {org.events.length === 0 ? <p className="text-body-sm text-ink-muted">Esta organización aún no tiene eventos.</p> : null}
        <ul className="flex flex-col gap-3">
          {org.events.map((event) => (
            <li key={event.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{event.name}</span>
                <Badge>{STATUS_LABELS[event.status]}</Badge>
                <span className="text-body-sm text-ink-muted">
                  {event.startsAtLocal.replace("T", " ").slice(0, 16)} · /e/{event.slug} · {event.groups} grupos · {event.passes} pases · {event.attending} confirmados
                </span>
              </div>
              <SubscriptionPanel subscription={subscriptionView(event)} action={setEventSubscription} />
            </li>
          ))}
        </ul>
        <AddEventForm organizationId={org.id} action={createClientEvent} />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-title font-semibold text-ink">Actividad de administración</h2>
          <Link href={`/admin/audit?org=${org.id}`} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
            Ver toda
          </Link>
        </div>
        <AuditTable entries={audit} showOrganization={false} />
      </section>
    </div>
  );
}

type AdminEvent = AdminOrganizationDetail["events"][number];

/** Fecha (AAAA-MM-DD) de un instante en la zona del evento. */
function localDate(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

const longDate = (instant: string, timeZone: string) =>
  new Intl.DateTimeFormat("es-MX", { timeZone, dateStyle: "long" }).format(new Date(instant));

function subscriptionView(event: AdminEvent): SubscriptionView {
  const sub = event.subscription;
  const status = subscriptionStatus({ isEnabled: sub.isEnabled, enabledUntil: sub.enabledUntil, hasHistory: sub.history.length > 0 });
  return {
    eventId: event.id,
    status,
    untilLabel: sub.enabledUntil ? longDate(sub.enabledUntil, event.timezone) : null,
    defaultUntil: status === "active" && sub.enabledUntil ? localDate(sub.enabledUntil, event.timezone) : defaultSubscriptionEnd(event.startsAtLocal),
    reference: sub.reference,
    history: sub.history.map((entry) => ({
      action: entry.action,
      createdAt: adminDate.format(new Date(entry.createdAt)),
      untilLabel: entry.enabledUntil ? longDate(entry.enabledUntil, event.timezone) : null,
      reference: entry.reference,
      notes: entry.notes,
      actorEmail: entry.actorEmail,
    })),
  };
}
