import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AppShell } from "@/components/app-shell/app-shell";
import {
  listMyOrganizations,
  requireOrganizationAccess,
} from "@/features/organizations/data/queries";
import { getPlatformRole, logPlatformAccess } from "@/lib/auth/platform";

/**
 * Layout de una organización. Verifica pertenencia (404 si no es miembro).
 * La verificación se repite en cada página y acción: el layout no es una
 * barrera de seguridad por sí solo (ADR-002).
 */
export default function OrganizationLayout({ children, params }: LayoutProps<"/app/[orgId]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <OrganizationShell params={params}>{children}</OrganizationShell>
    </Suspense>
  );
}

async function OrganizationShell({
  params,
  children,
}: Pick<LayoutProps<"/app/[orgId]">, "params" | "children">) {
  const { orgId } = await params;
  const access = await requireOrganizationAccess(orgId);
  const [organizations, role] = await Promise.all([listMyOrganizations(), getPlatformRole()]);
  if (access.supportMode) await logPlatformAccess("support.view", { organizationId: access.id });
  return (
    <AppShell
      organizationId={access.id}
      organizations={organizations}
      showAdminLink={role.isAdmin}
      supportOrganizationName={access.supportMode ? access.name : undefined}
    >
      {children}
    </AppShell>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-full flex-1" aria-busy="true" aria-label="Cargando panel">
      <div className="hidden w-[264px] shrink-0 flex-col gap-4 border-r border-line p-6 lg:flex">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="mt-6 h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="flex flex-1 flex-col gap-6 p-6 lg:p-10">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full max-w-3xl" />
      </div>
    </div>
  );
}
