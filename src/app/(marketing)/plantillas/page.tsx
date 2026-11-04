import type { Metadata } from "next";
import Link from "next/link";
import { EVENT_TYPE_LABELS } from "@/features/events/domain/status";
import { TEMPLATES, templateSwatches } from "@/templates/registry";

export const metadata: Metadata = {
  title: "Plantillas",
  description: "Diseños de invitación para bodas y XV años.",
};

/** Catálogo público de plantillas con enlaces a demostraciones. */
export default function TemplatesPage() {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-16 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-display-lg font-medium text-ink">Plantillas</h1>
        <p className="max-w-2xl text-ink-muted">
          Cada diseño se adapta a tu celebración: colores, tipografía y contenido. Mira un ejemplo con datos ficticios.
        </p>
      </header>
      <ul className="grid gap-6 md:grid-cols-3">
        {TEMPLATES.map((template) => (
          <li key={template.id}>
            <Link
              href={`/plantillas/${template.id}`}
              className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-md"
            >
              <span className="flex h-36" aria-hidden="true">
                {templateSwatches(template).map((color) => (
                  <span key={color} className="flex-1" style={{ backgroundColor: color }} />
                ))}
              </span>
              <span className="flex flex-1 flex-col gap-2 p-5">
                <span className="font-display text-title font-medium text-ink">{template.name}</span>
                <span className="text-body-sm font-medium text-primary">
                  {template.eventTypes.map((type) => EVENT_TYPE_LABELS[type]).join(" · ")}
                </span>
                <span className="text-body-sm text-ink-muted">{template.tagline}</span>
                <span className="mt-auto pt-2 text-body-sm font-semibold text-primary">Ver ejemplo →</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
