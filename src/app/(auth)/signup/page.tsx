import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { PUBLIC_SIGNUP_ENABLED } from "@/lib/features";
import { ROUTES } from "@/lib/auth/redirects";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignUpPage() {
  if (!PUBLIC_SIGNUP_ENABLED) {
    return (
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-display-lg font-medium text-ink">El registro está cerrado</h1>
          <p className="text-ink-muted">
            Por ahora, el equipo de getinvite crea tu cuenta al contratar tu invitación y te entrega tu usuario y contraseña.
          </p>
        </header>
        <p className="text-body-sm text-ink-muted">
          ¿Ya tienes tus datos de acceso?{" "}
          <Link href={ROUTES.login} className="font-semibold text-primary underline-offset-4 hover:underline">
            Iniciar sesión
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg font-medium text-ink">Crea tu cuenta</h1>
        <p className="text-ink-muted">
          Diseña tu invitación, comparte con tus invitados y recibe sus confirmaciones.
        </p>
      </header>

      <SignUpForm />

      <p className="text-body-sm text-ink-muted">
        ¿Ya tienes cuenta?{" "}
        <Link href={ROUTES.login} className="font-semibold text-primary underline-offset-4 hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
