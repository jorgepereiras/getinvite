import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { ROUTES } from "@/lib/auth/redirects";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignUpPage() {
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
