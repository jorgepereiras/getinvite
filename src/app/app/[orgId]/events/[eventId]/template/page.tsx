import type { Metadata } from "next";
import { Suspense } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { selectTemplate } from "@/features/events/actions";
import { TemplatePicker } from "@/features/events/components/template-picker";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { templatesFor } from "@/templates/registry";

export const metadata: Metadata = { title: "Elige el diseño" };

/** P-07 (y paso 3 del asistente con ?onboarding=1). */
export default function TemplatePage({ params, searchParams }: PageProps<"/app/[orgId]/events/[eventId]/template">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <TemplateContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TemplateContent({
  params,
  searchParams,
}: Pick<PageProps<"/app/[orgId]/events/[eventId]/template">, "params" | "searchParams">) {
  const { orgId, eventId } = await params;
  const { onboarding } = await searchParams;
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const isOnboarding = onboarding === "1";

  if (!canEditEvent(access)) {
    return <InlineAlert tone="info" title="Este evento está archivado y no se puede modificar." />;
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        {isOnboarding ? (
          <p className="text-label font-semibold tracking-[0.06em] text-ink-muted uppercase">Paso 3 de 3</p>
        ) : null}
        <h2 className="font-display text-display-md font-medium text-ink">Elige el estilo de tu invitación</h2>
        <p className="text-ink-muted">
          Podrás personalizar colores, tipografías y contenido más adelante en el editor.
          {access.event.status === "published" ? " Tus invitados verán el nuevo diseño cuando publiques los cambios." : ""}
        </p>
      </header>
      {isOnboarding ? (
        <InlineAlert tone="success" title="¡Tu evento se creó como borrador!" />
      ) : null}
      <TemplatePicker
        action={selectTemplate.bind(null, access.organization.id)}
        eventId={access.event.id}
        templates={templatesFor(access.event.type)}
        currentId={access.event.templateId}
        next={isOnboarding ? "overview" : "editor"}
        submitLabel={isOnboarding ? "Usar este diseño" : "Guardar diseño"}
      />
    </section>
  );
}
