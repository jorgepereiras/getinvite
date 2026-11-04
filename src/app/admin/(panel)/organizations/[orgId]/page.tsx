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
import { openSupportMode } from "@/features/platform-admin/actions";
import { AuditTable } from "@/features/platform-admin/components/audit-table";
import { adminDate, PageTitle, Table } from "@/features/platform-admin/components/ui";
import { getOrganizationDetail, listAuditLog } from "@/features/platform-admin/data";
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
        <Table head={["Nombre", "Correo", "Rol"]} empty={org.members.length === 0}>
          {org.members.map((member) => (
            <tr key={member.userId}>
              <td className="px-3 py-2">{member.fullName}</td>
              <td className="px-3 py-2">{member.email}</td>
              <td className="px-3 py-2">{ROLE_LABELS[member.role]}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title font-semibold text-ink">Eventos</h2>
        <Table head={["Evento", "Estado", "Fecha", "Habilitado", "Grupos", "Pases", "Confirmados"]} empty={org.events.length === 0}>
          {org.events.map((event) => (
            <tr key={event.id}>
              <td className="px-3 py-2">
                <span className="font-semibold">{event.name}</span>
                <span className="block text-caption text-ink-muted">/e/{event.slug}</span>
              </td>
              <td className="px-3 py-2">
                <Badge>{STATUS_LABELS[event.status]}</Badge>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{event.startsAtLocal.replace("T", " ").slice(0, 16)}</td>
              <td className="px-3 py-2">{event.enabled ? "Sí" : "No"}</td>
              <td className="px-3 py-2">{event.groups}</td>
              <td className="px-3 py-2">{event.passes}</td>
              <td className="px-3 py-2">{event.attending}</td>
            </tr>
          ))}
        </Table>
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
