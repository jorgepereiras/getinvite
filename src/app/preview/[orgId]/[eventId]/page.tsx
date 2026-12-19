import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LivePreview } from "@/features/invitation-editor/components/live-preview";
import { getInvitationPreview, mediaBaseUrl } from "@/features/public-invitation/data";
import { templateFontClassName } from "@/templates/fonts";
import { templatesFor } from "@/templates/registry";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";

export const metadata: Metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/**
 * P-21 Vista previa privada del BORRADOR (miembros del evento; cualquier estado).
 * Con `?embed=1` se usa dentro del editor y se actualiza en vivo.
 */
export default function PreviewPage({ params, searchParams }: PageProps<"/preview/[orgId]/[eventId]">) {
  return (
    <Suspense fallback={<div className="min-h-svh bg-paper" aria-busy="true" />}>
      <Preview params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({
  params,
  searchParams,
}: Pick<PageProps<"/preview/[orgId]/[eventId]">, "params" | "searchParams">) {
  const { orgId, eventId } = await params;
  const { embed } = await searchParams;
  const preview = await getInvitationPreview(orgId, eventId);
  if (!preview) notFound();
  const { model, payload, requestTime } = preview;
  const fonts = templateFontClassName(model.template);

  if (embed === "1") {
    // Todas las fuentes del tipo de evento: en el editor se puede cambiar de estilo sin recargar.
    const allFonts = templatesFor(model.event.type).map(templateFontClassName).join(" ");
    return <LivePreview initialPayload={payload} mediaBaseUrl={mediaBaseUrl()} fontClassName={allFonts} />;
  }

  return (
    <InvitationRenderer
      model={model}
      mode="preview"
      mediaBaseUrl={mediaBaseUrl()}
      now={requestTime}
      fontClassName={fonts}
      banner={
        <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-primary px-4 py-3 text-body-sm text-white">
          <span>
            <strong>Vista previa del borrador</strong> · así verán tus invitados la invitación cuando
            {model.event.status === "published" ? " publiques los cambios" : " la publiques"}.
          </span>
          <Link href={`/app/${orgId}/events/${eventId}`} className="font-semibold underline underline-offset-4">
            Volver al evento
          </Link>
        </div>
      }
    />
  );
}
