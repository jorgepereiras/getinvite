import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { Spinner } from "@/components/ui/spinner";
import { resolveDefaultOrganizationId } from "@/features/organizations/data/queries";
import { ROUTES } from "@/lib/auth/redirects";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Panel" };

/**
 * Entrada al panel: redirige a la última organización usada (o la primera).
 * Sin organización válida no hay acceso al panel: se envía a la creación inicial.
 */
export default function AppEntryPage({ searchParams }: PageProps<"/app">) {
  return (
    <main id="contenido" className="flex flex-1 items-center justify-center p-8">
      <Suspense fallback={<Spinner label="Cargando tu panel…" />}>
        <RedirectToOrganization searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function RedirectToOrganization({
  searchParams,
}: Pick<PageProps<"/app">, "searchParams">): Promise<ReactNode> {
  await requireUser(ROUTES.app);
  const organizationId = await resolveDefaultOrganizationId();
  if (!organizationId) redirect(ROUTES.onboarding);

  const { password } = await searchParams;
  redirect(`/app/${organizationId}${password === "updated" ? "?password=updated" : ""}`);
}
