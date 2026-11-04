import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getInvitationPreview, mediaBaseUrl } from "@/features/public-invitation/data";
import { templateFontClassName } from "@/templates/fonts";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";

export const metadata: Metadata = { title: "Vista previa", robots: { index: false, follow: false } };

/** P-21 Vista previa privada (miembros del evento; cualquier estado). */
export default function PreviewPage({ params }: PageProps<"/preview/[orgId]/[eventId]">) {
  return (
    <Suspense fallback={<div className="min-h-svh bg-paper" aria-busy="true" />}>
      <Preview params={params} />
    </Suspense>
  );
}

async function Preview({ params }: Pick<PageProps<"/preview/[orgId]/[eventId]">, "params">) {
  const { orgId, eventId } = await params;
  const preview = await getInvitationPreview(orgId, eventId);
  if (!preview) notFound();
  const { model, requestTime } = preview;

  return (
    <InvitationRenderer
      model={model}
      mode="preview"
      mediaBaseUrl={mediaBaseUrl()}
      now={requestTime}
      fontClassName={templateFontClassName(model.template)}
      banner={
        <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-primary px-4 py-3 text-body-sm text-white">
          <span>
            <strong>Vista previa</strong> · así verán tus invitados la invitación
            {model.event.status !== "published" ? " cuando la publiques" : ""}.
          </span>
          <Link href={`/app/${orgId}/events/${eventId}`} className="font-semibold underline underline-offset-4">
            Volver al evento
          </Link>
        </div>
      }
    />
  );
}
