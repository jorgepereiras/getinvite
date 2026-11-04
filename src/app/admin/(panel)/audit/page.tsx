import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { Skeleton } from "@/components/ui/skeleton";
import { AuditTable } from "@/features/platform-admin/components/audit-table";
import { PageTitle } from "@/features/platform-admin/components/ui";
import { listAuditLog } from "@/features/platform-admin/data";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Bitácora" };

export default function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <>
      <PageTitle
        title="Bitácora de administración"
        subtitle="Accesos y cambios de superadministradores en organizaciones de las que no son miembros. Solo lectura: nadie puede editarla ni borrarla."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Entries searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Entries({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  // El layout y la página se renderizan en paralelo: cada página verifica por su cuenta.
  await requirePlatformAdmin();
  const { org } = await searchParams;
  const organizationId = z.uuid().safeParse(org).success ? (org as string) : undefined;
  const entries = await listAuditLog({ organizationId, limit: 200 });
  return (
    <div className="flex flex-col gap-3">
      {organizationId ? (
        <p className="text-body-sm">
          Filtrado por organización ·{" "}
          <Link href="/admin/audit" className="font-semibold text-primary underline-offset-4 hover:underline">
            Quitar filtro
          </Link>
        </p>
      ) : null}
      <AuditTable entries={entries} />
      <p className="text-caption text-ink-muted">Se muestran los 200 registros más recientes.</p>
    </div>
  );
}
