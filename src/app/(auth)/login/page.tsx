import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { InlineAlert } from "@/components/ui/inline-alert";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { ROUTES, safeNextPath } from "@/lib/auth/redirects";
import { PUBLIC_SIGNUP_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg font-medium text-ink">Qué gusto verte de nuevo</h1>
        <p className="text-ink-muted">Entra para continuar con tu celebración.</p>
      </header>

      <Suspense fallback={<FormSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>

      {PUBLIC_SIGNUP_ENABLED ? (
        <p className="text-body-sm text-ink-muted">
          ¿No tienes cuenta?{" "}
          <Link href={ROUTES.signup} className="font-semibold text-primary underline-offset-4 hover:underline">
            Crear cuenta
          </Link>
        </p>
      ) : (
        <p className="text-body-sm text-ink-muted">¿Aún no tienes cuenta? El equipo de getinvite la crea al contratar tu invitación.</p>
      )}
    </div>
  );
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const nextParam = first(params.next);
  const next = nextParam ? safeNextPath(nextParam) : undefined;

  return (
    <div className="flex flex-col gap-5">
      {first(params.signedOut) ? (
        <InlineAlert tone="success" title="Cerraste sesión correctamente." />
      ) : null}
      {first(params.link) === "invalid" ? (
        <InlineAlert tone="warning" title="El enlace no es válido o ya expiró.">
          Inicia sesión o solicita un enlace nuevo.
        </InlineAlert>
      ) : null}
      {first(params.expired) ? (
        <InlineAlert tone="info" title="Tu sesión expiró. Vuelve a iniciar sesión." />
      ) : null}
      <SignInForm next={next} />
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden="true">
      <Skeleton className="h-[72px] w-full" />
      <Skeleton className="h-[72px] w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
