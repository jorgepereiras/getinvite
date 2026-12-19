"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";

/**
 * Pestañas del evento (EventNav): Resumen, Invitados y Confirmaciones (también
 * viewer), Mensajes, Invitación (abre el editor) y Entrada (owner/editor) y Administrar (owner).
 */
export function EventTabs({
  baseHref,
  showEditor,
  showManage,
  previewHref,
}: {
  baseHref: string;
  showEditor: boolean;
  showManage: boolean;
  previewHref: string;
}) {
  const pathname = usePathname();
  const tabs = [
    { href: baseHref, label: "Resumen", active: pathname === baseHref },
    { href: `${baseHref}/guests`, label: "Invitados", active: pathname.startsWith(`${baseHref}/guests`) },
    { href: `${baseHref}/responses`, label: "Confirmaciones", active: pathname.startsWith(`${baseHref}/responses`) },
    ...(showEditor
      ? [
          { href: `${baseHref}/messages`, label: "Mensajes", active: pathname.startsWith(`${baseHref}/messages`) },
          { href: `${baseHref}/editor`, label: "Invitación", active: pathname.startsWith(`${baseHref}/editor`) },
          { href: `${baseHref}/checkin`, label: "Entrada", active: pathname.startsWith(`${baseHref}/checkin`) },
        ]
      : []),
    ...(showManage
      ? [{ href: `${baseHref}/settings`, label: "Administrar", active: pathname.startsWith(`${baseHref}/settings`) }]
      : []),
  ];

  return (
    <nav aria-label="Secciones del evento" className="border-b border-line">
      <ul className="-mb-px flex gap-4 overflow-x-auto sm:gap-6">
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
        <li className="ml-auto">
          <Link
            href={previewHref}
            className="inline-flex min-h-11 items-center gap-1 px-1 font-semibold whitespace-nowrap text-primary underline-offset-4 hover:underline"
          >
            Vista previa ↗
          </Link>
        </li>
      </ul>
    </nav>
  );
}
