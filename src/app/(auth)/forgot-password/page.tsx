import type { Metadata } from "next";
import Link from "next/link";
import { EmailRequestForm } from "@/features/auth/components/email-request-form";
import { requestPasswordReset } from "@/features/auth/actions";
import { ROUTES } from "@/lib/auth/redirects";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg font-medium text-ink">Recupera tu acceso</h1>
        <p className="text-ink-muted">
          Escribe tu correo y te enviaremos un enlace para crear una nueva contraseña.
        </p>
      </header>
      <EmailRequestForm action={requestPasswordReset} submitLabel="Enviar enlace" />
      <Link href={ROUTES.login} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
        Volver a iniciar sesión
      </Link>
    </div>
  );
}
