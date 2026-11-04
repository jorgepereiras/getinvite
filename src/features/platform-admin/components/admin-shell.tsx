import Link from "next/link";
import { type ReactNode } from "react";
import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { Wordmark } from "@/components/brand/wordmark";
import { AdminNav } from "./admin-nav";

/** Panel de plataforma: interfaz utilitaria (excepción de estilo aprobada para P-20). */
export function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-line bg-ink text-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Wordmark size="sm" className="text-white" />
            <span className="rounded-sm bg-white/15 px-2 py-0.5 text-caption font-semibold tracking-wide uppercase">Administración</span>
          </div>
          <div className="flex items-center gap-3 text-body-sm">
            <span className="hidden text-white/80 sm:inline">{email}</span>
            <Link href="/app" className="font-semibold underline-offset-4 hover:underline">
              Mi panel
            </Link>
          </div>
        </div>
        <AdminNav />
      </header>
      <main id="contenido" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-6">
        <SignOutButton />
      </footer>
    </div>
  );
}
