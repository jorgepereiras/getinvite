import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MfaSetup } from "@/features/platform-admin/components/mfa-setup";
import { ADMIN_ROUTES, getPlatformRole } from "@/lib/auth/platform";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Verificación en dos pasos", robots: { index: false } };

/** MFA obligatoria del superadmin (SA-01). Usuarios sin el rol → 404. */
export default function AdminMfaPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-10">
      <Card padding="lg" className="flex w-full max-w-md flex-col gap-5">
        <Wordmark size="sm" className="text-primary" />
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-display-md font-medium text-ink">Verificación en dos pasos</h1>
          <p className="text-body-sm text-ink-muted">
            El panel de administración da acceso a los datos de todos los clientes, por eso pide un código de tu app autenticadora.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Mfa />
        </Suspense>
      </Card>
    </div>
  );
}

async function Mfa() {
  await requireUser(ADMIN_ROUTES.home);
  const role = await getPlatformRole();
  if (!role.isAdmin) notFound();
  if (role.mfa) redirect(ADMIN_ROUTES.home);
  return <MfaSetup />;
}
