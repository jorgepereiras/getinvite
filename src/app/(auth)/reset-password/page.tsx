import type { Metadata } from "next";
import { Suspense } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { ROUTES } from "@/lib/auth/redirects";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Nueva contraseña", robots: { index: false } };

/**
 * Se llega desde el enlace de recuperación (/auth/confirm crea la sesión de
 * recuperación) o, con `?inicial=1`, al entrar con la contraseña temporal que
 * entregó el superadmin (ADR-032).
 */
export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg font-medium text-ink">Crea una nueva contraseña</h1>
        <p className="text-ink-muted">Elige una contraseña que no uses en otros sitios.</p>
      </header>
      <Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <ResetPasswordContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResetPasswordContent({ searchParams }: Pick<PageProps<"/reset-password">, "searchParams">) {
  const user = await getSessionUser();
  const { inicial } = await searchParams;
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
  if (inicial === "1") {
    return (
      <div className="flex flex-col gap-6">
        <InlineAlert tone="info" title="Bienvenido. Antes de continuar, crea tu propia contraseña.">
          La que recibiste es temporal: reemplázala por una que solo tú conozcas.
        </InlineAlert>
        <NewPasswordForm />
      </div>
    );
  }
  return <NewPasswordForm />;
}
