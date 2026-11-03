import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SparklesIcon } from "@/components/ui/icons";
import { BRAND_NAME, BRAND_SLOGAN } from "@/lib/brand";

/**
 * Página inicial TEMPORAL. Se reemplazará por la landing comercial cuando se
 * defina el canal de ventas (la marca ya está definida, UX-01). No enlaza a rutas que aún no existen.
 */

type Concept = {
  name: string;
  forEvents: string;
  description: string;
  swatches: string[];
};

// Muestras de las paletas por defecto de docs/ux/invitation-themes.md.
const concepts: Concept[] = [
  {
    name: "Romantic",
    forEvents: "Bodas",
    description: "Papelería de jardín al atardecer: suave, luminosa e íntima.",
    swatches: ["#FBF6F2", "#F4E9E4", "#D4A9A3", "#94474F", "#3B2A2A"],
  },
  {
    name: "Elegant",
    forEvents: "Bodas y XV formales",
    description: "Etiqueta de alto contraste con filetes dorados.",
    swatches: ["#121417", "#1B1E23", "#A88A4E", "#C9A862", "#F2EDE3"],
  },
  {
    name: "Celebration",
    forEvents: "XV años",
    description: "Fiesta luminosa y glamorosa, joven sin ser infantil.",
    swatches: ["#FFF7FA", "#FCE4EF", "#E7B04B", "#A8195F", "#2A1730"],
  },
];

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
          {concepts.map((concept) => (
            <li key={concept.name}>
              <Card className="flex h-full flex-col gap-4">
                <div className="flex h-16 overflow-hidden rounded-md" aria-hidden="true">
                  {concept.swatches.map((color) => (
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
                    {concept.forEvents}
                  </p>
                </div>
                <p className="text-body-sm text-ink-muted">
                  {concept.description}
                </p>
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
