"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";

const ITEMS = [
  { href: "/admin", label: "Inicio", exact: true },
  { href: "/admin/organizations", label: "Organizaciones" },
  { href: "/admin/users", label: "Usuarios" },
  { href: "/admin/audit", label: "Bitácora" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Administración" className="mx-auto w-full max-w-6xl px-2 sm:px-4">
      <ul className="flex gap-1 overflow-x-auto">
        {ITEMS.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 px-3 text-body-sm font-semibold whitespace-nowrap",
                  active ? "border-champagne text-white" : "border-transparent text-white/70 hover:text-white",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
