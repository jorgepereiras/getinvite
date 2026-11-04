import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/features/organizations/schemas";
import { adminDate, PageTitle, SearchForm, Table } from "@/features/platform-admin/components/ui";
import { searchUsers } from "@/features/platform-admin/data";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Usuarios" };

/** Usuarios (solo lectura en esta iteración; acciones en la iteración C). */
export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <>
      <PageTitle title="Usuarios" subtitle="Busca por correo o nombre." />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  // El layout y la página se renderizan en paralelo: cada página verifica por su cuenta.
  await requirePlatformAdmin();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const rows = await searchUsers(query);

  return (
    <div className="flex flex-col gap-4">
      <SearchForm action="/admin/users" query={query} placeholder="Buscar usuarios" />
      <Table head={["Usuario", "Organizaciones", "Alta", "Último acceso"]} empty={rows.length === 0}>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="px-3 py-2">
              <span className="font-semibold">{row.fullName ?? "—"}</span>
              <span className="block">{row.email}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {row.isAdmin ? <Badge tone="primary">Superadmin</Badge> : null}
                {row.banned ? <Badge tone="danger">Bloqueado</Badge> : null}
              </span>
            </td>
            <td className="px-3 py-2">
              {row.organizations.length === 0 ? (
                <span className="text-ink-muted">—</span>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {row.organizations.map((org) => (
                    <li key={org.id}>
                      <Link href={`/admin/organizations/${org.id}`} className="text-primary underline-offset-4 hover:underline">
                        {org.name}
                      </Link>{" "}
                      <span className="text-caption text-ink-muted">({ROLE_LABELS[org.role]})</span>
                    </li>
                  ))}
                </ul>
              )}
            </td>
            <td className="px-3 py-2 whitespace-nowrap">{adminDate.format(new Date(row.createdAt))}</td>
            <td className="px-3 py-2 whitespace-nowrap">{row.lastSignInAt ? adminDate.format(new Date(row.lastSignInAt)) : "Nunca"}</td>
          </tr>
        ))}
      </Table>
      <p className="text-caption text-ink-muted">Se muestran hasta 50 resultados, los más recientes primero.</p>
    </div>
  );
}
