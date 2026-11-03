import { type ReactNode } from "react";
import { BRAND_NAME } from "@/lib/brand";

type StatusPageProps = {
  icon: ReactNode;
  title: string;
  description: string;
  actions?: ReactNode;
};

/**
 * Pantalla completa para estados no felices (404, errores, enlaces no válidos):
 * estética neutra del producto, sin datos del evento (screen-specifications.md I-03).
 */
export function StatusPage({
  icon,
  title,
  description,
  actions,
}: StatusPageProps) {
  return (
    <main
      id="contenido"
      className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6"
    >
      <div className="flex max-w-md flex-col items-center gap-5">
        <div className="flex size-16 items-center justify-center rounded-full border border-line bg-surface text-champagne shadow-sm">
          {icon}
        </div>
        <h1 className="font-display text-display-md font-medium text-balance text-ink">
          {title}
        </h1>
        <p className="text-pretty text-ink-muted">{description}</p>
        {actions ? (
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">{actions}</div>
        ) : null}
      </div>
      <p className="mt-16 text-caption text-ink-subtle">{BRAND_NAME}</p>
    </main>
  );
}
