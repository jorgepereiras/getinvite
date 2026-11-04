import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_LABELS } from "@/features/events/domain/status";
import { formatBytes, PageTitle } from "@/features/platform-admin/components/ui";
import { getAdminOverview } from "@/features/platform-admin/data";
import { requirePlatformAdmin } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Inicio" };

const STORAGE_LIMIT = 1024 * 1024 * 1024; // Supabase Free (docs/database/storage.md §7)

export default function AdminHomePage() {
  return (
    <>
      <PageTitle title="Resumen de la plataforma" subtitle="Datos en vivo de todas las organizaciones." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Overview />
      </Suspense>
    </>
  );
}

async function Overview() {
  // El layout y la página se renderizan en paralelo: cada página verifica por su cuenta.
  await requirePlatformAdmin();
  const data = await getAdminOverview();
  const events = Object.entries(data.events);
  const storagePercent = Math.round((data.storageBytes / STORAGE_LIMIT) * 100);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="admin-metrics">
        <Metric label="Organizaciones" value={data.organizations} href="/admin/organizations" />
        <Metric label="Usuarios" value={data.users} hint={`${data.usersLast30Days} en los últimos 30 días`} href="/admin/users" />
        <Metric label="Grupos de invitados" value={data.guestGroups} />
        <Metric label="Invitados" value={data.guests} />
      </div>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-4">
          <h2 className="mb-3 font-semibold text-ink">Eventos por estado</h2>
          {events.length === 0 ? (
            <p className="text-body-sm text-ink-muted">Aún no hay eventos.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-body-sm">
              {events.map(([status, total]) => (
                <li key={status} className="flex justify-between">
                  <span>{STATUS_LABELS[status as keyof typeof STATUS_LABELS] ?? status}</span>
                  <span className="font-semibold">{total}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-lg border border-line bg-surface p-4">
          <h2 className="mb-3 font-semibold text-ink">Almacenamiento (plan Supabase Free)</h2>
          <p className="text-body-sm text-ink">
            {formatBytes(data.storageBytes)} de 1 GB ({storagePercent} %) · fotos registradas: {formatBytes(data.mediaBytes)}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
            <div className={storagePercent >= 70 ? "h-full bg-warning" : "h-full bg-champagne"} style={{ width: `${Math.min(storagePercent, 100)}%` }} />
          </div>
          {storagePercent >= 70 ? <p className="mt-2 text-body-sm text-warning">Más del 70 %: ejecuta la limpieza de huérfanos y evalúa el plan Pro.</p> : null}
          <p className="mt-3 text-caption text-ink-muted">Superadministradores: {data.admins}</p>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, hint, href }: { label: string; value: number; hint?: string; href?: string }) {
  const content: ReactNode = (
    <>
      <span className="block text-body-sm text-ink-muted">{label}</span>
      <span className="block text-display-md font-semibold text-ink">{value.toLocaleString("es-MX")}</span>
      {hint ? <span className="block text-caption text-ink-muted">{hint}</span> : null}
    </>
  );
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      {href ? (
        <Link href={href} className="block hover:text-primary">
          {content}
        </Link>
      ) : (
        content
      )}
    </div>
  );
}
