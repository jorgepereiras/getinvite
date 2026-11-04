import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { adminDate, PageTitle, SearchForm, Table } from "@/features/platform-admin/components/ui";
import { searchOrganizations } from "@/features/platform-admin/data";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Organizaciones" };

export default function AdminOrganizationsPage({ searchParams }: PageProps<"/admin/organizations">) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageTitle title="Organizaciones" subtitle="Busca por nombre, correo del propietario o nombre/enlace de un evento." />
        <Link href="/admin/clients/new" className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 font-semibold text-white">
          + Nuevo cliente
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/admin/organizations">, "searchParams">) {
  // El layout y la página se renderizan en paralelo: cada página verifica por su cuenta.
  await requirePlatformAdmin();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const rows = await searchOrganizations(query);

  return (
    <div className="flex flex-col gap-4">
      <SearchForm action="/admin/organizations" query={query} placeholder="Buscar organizaciones" />
      <Table head={["Organización", "Propietario", "Miembros", "Eventos", "Publicados", "Alta"]} empty={rows.length === 0}>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="px-3 py-2">
              <Link href={`/admin/organizations/${row.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                {row.name}
              </Link>
            </td>
            <td className="px-3 py-2">
              {row.ownerEmail ?? "—"}
              {row.ownerName ? <span className="block text-caption text-ink-muted">{row.ownerName}</span> : null}
            </td>
            <td className="px-3 py-2">{row.members}</td>
            <td className="px-3 py-2">{row.eventsTotal}</td>
            <td className="px-3 py-2">{row.eventsPublished}</td>
            <td className="px-3 py-2 whitespace-nowrap">{adminDate.format(new Date(row.createdAt))}</td>
          </tr>
        ))}
      </Table>
      <p className="text-caption text-ink-muted">Se muestran hasta 50 resultados, los más recientes primero.</p>
    </div>
  );
}
