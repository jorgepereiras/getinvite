import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MembersList } from "@/features/organizations/components/members-list";
import { RenameOrganizationForm } from "@/features/organizations/components/rename-organization-form";
import {
  hasRole,
  listOrganizationMembers,
  requireOrganizationAccess,
} from "@/features/organizations/data/queries";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/features/organizations/schemas";

export const metadata: Metadata = { title: "Organización" };

/** P-17 Organización: datos (owner edita) y miembros (lectura). */
export default function OrganizationSettingsPage({ params }: PageProps<"/app/[orgId]/settings">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <h1 className="font-display text-display-lg font-medium text-ink">Organización</h1>
      <Suspense fallback={<SettingsSkeleton />}>
        <OrganizationSettings params={params} />
      </Suspense>
    </div>
  );
}

async function OrganizationSettings({ params }: Pick<PageProps<"/app/[orgId]/settings">, "params">) {
  const { orgId } = await params;
  const access = await requireOrganizationAccess(orgId);
  const members = await listOrganizationMembers(access.id);
  const isOwner = hasRole(access, ["owner"]);

  return (
    <>
      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-title font-semibold text-ink">Datos de la organización</h2>
          <p className="text-body-sm text-ink-muted">
            Tu rol: <strong className="text-ink">{ROLE_LABELS[access.role]}</strong> ·{" "}
            {ROLE_DESCRIPTIONS[access.role]}
          </p>
        </div>
        {isOwner ? (
          <RenameOrganizationForm organizationId={access.id} currentName={access.name} />
        ) : (
          <dl className="flex flex-col gap-1">
            <dt className="text-body-sm font-semibold text-ink">Nombre</dt>
            <dd className="text-ink">{access.name}</dd>
            <dd className="text-body-sm text-ink-muted">Solo el propietario puede cambiar el nombre.</dd>
          </dl>
        )}
      </Card>

      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-title font-semibold text-ink">Miembros</h2>
          <p className="text-body-sm text-ink-muted">
            Personas con acceso a los eventos de esta organización.
          </p>
        </div>
        <MembersList members={members} />
      </Card>
    </>
  );
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
