import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { Card } from "@/components/ui/card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordChangeForm, ProfileForm } from "@/features/account/components/profile-form";
import { getMyProfile } from "@/features/account/data";
import { ROUTES } from "@/lib/auth/redirects";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mi cuenta" };

/** P-18 Mi perfil. */
export default function AccountPage() {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6 lg:py-12">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={ROUTES.app}
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeftIcon />
          Volver al panel
        </Link>
        <Wordmark size="sm" className="text-primary" />
      </div>
      <h1 className="font-display text-display-lg font-medium text-ink">Mi cuenta</h1>
      <Suspense fallback={<Skeleton className="h-72 w-full" />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  await requireUser(ROUTES.account);
  const profile = await getMyProfile();
  return (
    <>
      <Card className="flex flex-col gap-5">
        <h2 className="text-title font-semibold text-ink">Datos personales</h2>
        <ProfileForm fullName={profile.fullName} email={profile.email} />
      </Card>
      <Card className="flex flex-col gap-5">
        <h2 className="text-title font-semibold text-ink">Contraseña</h2>
        <PasswordChangeForm />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-title font-semibold text-ink">Sesión</h2>
        <SignOutButton className="sm:max-w-xs" />
      </Card>
    </>
  );
}
