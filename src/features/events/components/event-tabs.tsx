"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";

/**
 * Pestañas del evento (EventNav). En esta iteración: Resumen y Ajustes.
 * Invitación, Invitados y Confirmaciones se agregarán con sus módulos.
 */
export function EventTabs({ baseHref, showSettings }: { baseHref: string; showSettings: boolean }) {
  const pathname = usePathname();
  const tabs = [
    { href: baseHref, label: "Resumen", active: pathname === baseHref },
    ...(showSettings
      ? [{ href: `${baseHref}/settings`, label: "Ajustes", active: pathname.startsWith(`${baseHref}/settings`) }]
      : []),
  ];

  return (
    <nav aria-label="Secciones del evento" className="border-b border-line">
      <ul className="-mb-px flex gap-6 overflow-x-auto">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center border-b-2 px-1 font-semibold whitespace-nowrap transition-colors",
                tab.active ? "border-primary text-primary" : "border-transparent text-ink-muted hover:text-ink",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
