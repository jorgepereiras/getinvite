"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Enlace de navegación del panel con estado activo (`aria-current="page"`). */
export function NavLink({
  href,
  exact = false,
  alsoActiveFor = [],
  icon,
  children,
}: {
  href: string;
  exact?: boolean;
  /** Prefijos adicionales que marcan el enlace como activo. */
  alsoActiveFor?: string[];
  icon?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const active =
    (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)) ||
    alsoActiveFor.some((prefix) => pathname.startsWith(prefix));

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      // En móvil el menú es un <details>: se cierra al elegir una opción.
      onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-md px-3 text-body font-medium transition-colors",
        active ? "bg-primary-soft text-primary" : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
      )}
    >
      {icon}
      {children}
    </Link>
  );
}
