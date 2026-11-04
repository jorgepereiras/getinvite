import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateOrganizationForm } from "@/features/organizations/components/create-organization-form";
import { listMyOrganizations } from "@/features/organizations/data/queries";
import { ROUTES } from "@/lib/auth/redirects";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Crea tu organización" };

/** Solo para usuarios autenticados SIN organización (DB-03). */
export default function OnboardingPage() {
  return (
    <main id="contenido" className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <Wordmark size="sm" className="text-primary" />
      <Card padding="lg" className="w-full max-w-md">
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <OnboardingContent />
        </Suspense>
      </Card>
    </main>
  );
}

async function OnboardingContent() {
  await requireUser(ROUTES.onboarding);
  const organizations = await listMyOrganizations();
  if (organizations.length > 0) redirect(ROUTES.app);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-md font-medium text-ink">Crea tu organización</h1>
        <p className="text-ink-muted">
          Tu organización agrupa tus eventos. Puede llevar el nombre de tu celebración o el tuyo.
        </p>
      </header>
      <CreateOrganizationForm />
    </div>
  );
}
