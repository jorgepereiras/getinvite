import Link from "next/link";
import { type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { CalendarIcon, MenuIcon, SettingsIcon, UserIcon } from "@/components/ui/icons";
import { type OrganizationSummary } from "@/features/organizations/data/queries";
import { ROUTES } from "@/lib/auth/redirects";
import { NavLink } from "./nav-link";
import { OrganizationSwitcher } from "./organization-switcher";
import { SignOutButton } from "./sign-out-button";

type AppShellNavProps = {
  organizationId: string;
  organizations: OrganizationSummary[];
  /** Superadmin (ADR-032): muestra el acceso al panel de plataforma. */
  showAdminLink?: boolean;
};

function Navigation({
  organizationId,
  organizations,
  showAdminLink,
  variant,
}: AppShellNavProps & { variant: "desktop" | "mobile" }) {
  return (
    <div className="flex h-full flex-col gap-6">
      <OrganizationSwitcher organizations={organizations} currentId={organizationId} idSuffix={variant} />
      <nav aria-label="Principal" className="flex flex-col gap-1">
        <NavLink
          href={`/app/${organizationId}`}
          exact
          alsoActiveFor={[`/app/${organizationId}/events`]}
          icon={<CalendarIcon />}
        >
          Mis eventos
        </NavLink>
        <NavLink href={`/app/${organizationId}/settings`} icon={<SettingsIcon />}>
          Organización
        </NavLink>
      </nav>
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-4">
        {showAdminLink ? (
          <NavLink href="/admin" icon={<SettingsIcon />}>
            Administración
          </NavLink>
        ) : null}
        <NavLink href={ROUTES.account} icon={<UserIcon />}>
          Mi cuenta
        </NavLink>
        <SignOutButton />
      </div>
    </div>
  );
}

/**
 * Estructura del panel (design-system.md §8.5):
 * - ≥ 1024 px: barra lateral fija de 264 px.
 * - Móvil: barra superior con menú desplegable (<details>, accesible y sin JS).
 */
export function AppShell({
  organizationId,
  organizations,
  showAdminLink,
  supportOrganizationName,
  children,
}: AppShellNavProps & { children: ReactNode; supportOrganizationName?: string }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-svh w-[264px] shrink-0 flex-col gap-8 border-r border-line bg-paper px-3 py-6 lg:flex">
        <Wordmark size="sm" className="px-3 text-primary" />
        <Navigation organizationId={organizationId} organizations={organizations} showAdminLink={showAdminLink} variant="desktop" />
      </aside>

      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
        <details className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
            <Wordmark size="sm" className="text-primary" />
            <span className="flex items-center gap-2 text-body-sm font-semibold text-ink">
              <span className="sr-only group-open:hidden">Abrir menú</span>
              <span className="sr-only hidden group-open:inline">Cerrar menú</span>
              <MenuIcon />
            </span>
          </summary>
          <div className="border-t border-line px-3 py-4">
            <Navigation organizationId={organizationId} organizations={organizations} showAdminLink={showAdminLink} variant="mobile" />
          </div>
        </details>
      </header>

      <main id="contenido" className="flex min-w-0 flex-1 flex-col">
        {supportOrganizationName ? (
          <div role="status" className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-2 bg-warning px-4 py-2 text-body-sm font-semibold text-white lg:top-0 lg:px-10">
            <span>Modo soporte · estás viendo “{supportOrganizationName}”. Tus cambios quedan registrados.</span>
            <Link href="/admin/organizations" className="underline underline-offset-4">
              Volver a Administración
            </Link>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
