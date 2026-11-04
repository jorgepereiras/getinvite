import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyProfile } from "@/features/account/data";
import { requireOrganizationAccess } from "@/features/organizations/data/queries";

export const metadata: Metadata = { title: "Mis eventos" };

/** P-05 Mis eventos. Los eventos llegan en la siguiente iteración (F-04). */
export default function OrganizationHomePage({ params, searchParams }: PageProps<"/app/[orgId]">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      <Suspense fallback={<HomeSkeleton />}>
        <OrganizationHome params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OrganizationHome({ params, searchParams }: Pick<PageProps<"/app/[orgId]">, "params" | "searchParams">) {
  const { orgId } = await params;
  const access = await requireOrganizationAccess(orgId);
  const profile = await getMyProfile();
  const { password } = await searchParams;
  const firstName = profile.fullName.split(" ")[0] ?? profile.fullName;
  const canCreate = access.role !== "viewer";

  return (
    <>
      {password === "updated" ? <InlineAlert tone="success" title="Tu contraseña se actualizó." /> : null}
      <header className="flex flex-col gap-2">
        <p className="text-label font-semibold tracking-[0.06em] text-ink-muted uppercase">{access.name}</p>
        <h1 className="font-display text-display-lg font-medium text-ink">Hola, {firstName}</h1>
        <p className="text-ink-muted">Tus celebraciones aparecerán aquí.</p>
      </header>

      <EmptyState
        illustration={<RingsIllustration />}
        title="Tu primera celebración empieza aquí"
        description={
          canCreate
            ? "Crea tu evento, elige un diseño y compártelo en minutos."
            : "Cuando se cree un evento en esta organización, podrás consultarlo aquí."
        }
        action={
          canCreate ? (
            <Button disabled aria-describedby="crear-evento-pronto">
              Crear mi primer evento
            </Button>
          ) : undefined
        }
      />
      {canCreate ? (
        <p id="crear-evento-pronto" className="-mt-4 text-center text-body-sm text-ink-muted">
          La creación de eventos estará disponible muy pronto.
        </p>
      ) : null}
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** Ilustración de línea (anillos) para el estado vacío. */
function RingsIllustration() {
  return (
    <svg width="96" height="64" viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="36" cy="36" r="20" />
      <circle cx="60" cy="36" r="20" />
      <path d="M60 10l4-6 4 6-4 4z" />
    </svg>
  );
}
