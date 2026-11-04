import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SparklesIcon } from "@/components/ui/icons";
import Link from "next/link";
import { EVENT_TYPE_LABELS } from "@/features/events/domain/status";
import { BRAND_NAME, BRAND_SLOGAN } from "@/lib/brand";
import { TEMPLATES, templateSwatches } from "@/templates/registry";

/**
 * Página inicial TEMPORAL. Se reemplazará por la landing comercial cuando se
 * defina el canal de ventas (la marca ya está definida, UX-01). No enlaza a rutas que aún no existen.
 */

export default function HomePage() {
  return (
    <main id="contenido" className="flex flex-1 flex-col">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-20 pb-12 sm:px-6 lg:px-8 lg:pt-28">
        <Badge tone="primary" icon={<SparklesIcon size={16} />}>
          En construcción
        </Badge>
        <h1 className="max-w-3xl font-display text-display-lg font-medium text-balance text-ink lg:text-display-xl">
          Invitaciones que se sienten como el gran día
        </h1>
        <p className="max-w-2xl text-subtitle text-pretty text-ink-muted">
          Diseña la invitación de tu boda o tus XV años, compártela con cada
          familia por WhatsApp y recibe sus confirmaciones en un solo lugar.
        </p>
      </section>

      <section
        aria-labelledby="estilos"
        className="mx-auto w-full max-w-5xl px-4 pb-24 sm:px-6 lg:px-8"
      >
        <h2
          id="estilos"
          className="mb-6 text-label font-semibold tracking-(--text-label--letter-spacing) text-ink-muted uppercase"
        >
          Estilos de invitación
        </h2>
        <ul className="grid gap-5 md:grid-cols-3">
          {TEMPLATES.map((concept) => (
            <li key={concept.id}>
              <Card className="flex h-full flex-col gap-4">
                <div className="flex h-16 overflow-hidden rounded-md" aria-hidden="true">
                  {templateSwatches(concept).map((color) => (
                    <span
                      key={color}
                      className="flex-1"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-title font-medium text-ink">
                    {concept.name}
                  </h3>
                  <p className="text-body-sm font-medium text-primary">
                    {concept.eventTypes.map((type) => EVENT_TYPE_LABELS[type]).join(" · ")}
                  </p>
                </div>
                <p className="text-body-sm text-ink-muted">{concept.tagline}</p>
                <Link href={`/plantillas/${concept.id}`} className="mt-auto text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
                  Ver ejemplo
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto border-t border-line px-4 py-6 text-center text-caption text-ink-subtle">
        {BRAND_NAME} · {BRAND_SLOGAN.toLowerCase()}
      </footer>
    </main>
  );
}
