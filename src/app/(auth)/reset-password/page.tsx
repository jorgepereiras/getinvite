import type { Metadata } from "next";
import { Suspense } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { ROUTES } from "@/lib/auth/redirects";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Nueva contraseña", robots: { index: false } };

/** Se llega desde el enlace de recuperación (/auth/confirm crea la sesión de recuperación). */
export default function ResetPasswordPage() {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg font-medium text-ink">Crea una nueva contraseña</h1>
        <p className="text-ink-muted">Elige una contraseña que no uses en otros sitios.</p>
      </header>
      <Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <ResetPasswordContent />
      </Suspense>
    </div>
  );
}

async function ResetPasswordContent() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <InlineAlert
        tone="warning"
        title="El enlace expiró o ya se usó."
        action={
          <LinkButton href={ROUTES.forgotPassword} size="sm">
            Solicitar un enlace nuevo
          </LinkButton>
        }
      >
        Por seguridad, los enlaces de recuperación solo funcionan una vez y por tiempo limitado.
      </InlineAlert>
    );
  }
  return <NewPasswordForm />;
}
