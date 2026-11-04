import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EnvelopeIcon } from "@/components/ui/icons";
import { EmailRequestForm } from "@/features/auth/components/email-request-form";
import { resendConfirmation } from "@/features/auth/actions";
import { ROUTES } from "@/lib/auth/redirects";

export const metadata: Metadata = { title: "Confirma tu correo" };

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex size-14 items-center justify-center rounded-full border border-line bg-surface text-champagne shadow-sm">
        <EnvelopeIcon size={26} />
      </div>
      <Suspense fallback={<Heading sent="signup" />}>
        <HeadingFromParams searchParams={searchParams} />
      </Suspense>

      <section aria-labelledby="reenviar" className="flex flex-col gap-4 border-t border-line pt-6">
        <h2 id="reenviar" className="text-subtitle font-semibold text-ink">
          ¿No te llegó el correo?
        </h2>
        <p className="text-body-sm text-ink-muted">
          Revisa tu carpeta de spam o solicita un nuevo enlace.
        </p>
        <EmailRequestForm action={resendConfirmation} submitLabel="Reenviar enlace" />
      </section>

      <Link href={ROUTES.login} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
        Volver a iniciar sesión
      </Link>
    </div>
  );
}

async function HeadingFromParams({ searchParams }: Pick<PageProps<"/verify-email">, "searchParams">) {
  const { sent } = await searchParams;
  return <Heading sent={sent === "unconfirmed" ? "unconfirmed" : "signup"} />;
}

function Heading({ sent }: { sent: "signup" | "unconfirmed" }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className="font-display text-display-lg font-medium text-ink">Revisa tu correo</h1>
      <p className="text-ink-muted">
        {sent === "unconfirmed"
          ? "Tu cuenta aún no está confirmada. Abre el enlace que te enviamos para activarla."
          : "Si el correo es válido, te enviamos un enlace para confirmar tu cuenta. Ábrelo para empezar."}
      </p>
    </header>
  );
}
