import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OpenRsvpForm } from "@/features/public-invitation/components/open-rsvp-form";
import { getPublicInvitation, mediaBaseUrl } from "@/features/public-invitation/data";
import { submitOpenRsvp } from "@/features/public-invitation/open-rsvp-actions";
import { formatLocal } from "@/features/events/domain/datetime";
import { BRAND_NAME } from "@/lib/brand";
import { templateFontClassName } from "@/templates/fonts";
import { EVENT_EYEBROW } from "@/templates/renderer/context";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";
import { type InvitationModel } from "@/templates/schema/invitation";

/** Las invitaciones no se indexan (S-10); sí se comparten (Open Graph para WhatsApp). */
const NO_INDEX: Metadata["robots"] = { index: false, follow: false, googleBot: { index: false, follow: false } };

function shareText(model: InvitationModel) {
  const hero = model.sections.find((section) => section.type === "hero");
  const heroConfig = hero?.type === "hero" ? hero.config : undefined;
  const eyebrow = EVENT_EYEBROW[model.event.type];
  const title = heroConfig?.title ?? eyebrow;
  const date = formatLocal(model.event.startsAtLocal).split(" · ")[0] ?? "";
  return { title, description: `${eyebrow} · ${date.charAt(0).toUpperCase()}${date.slice(1)}` };
}

export async function generateMetadata({ params }: PageProps<"/e/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicInvitation(slug);
  if (result.status !== "ok") {
    return { title: { absolute: `Invitación · ${BRAND_NAME}` }, robots: NO_INDEX };
  }
  const { title, description } = shareText(result.model);
  return {
    title: { absolute: title },
    description,
    robots: NO_INDEX,
    alternates: { canonical: `/e/${result.model.event.slug}` },
    openGraph: {
      type: "website",
      locale: "es_MX",
      siteName: BRAND_NAME,
      url: `/e/${result.model.event.slug}`,
      title,
      description,
      // La imagen la genera opengraph-image.tsx (1200×630) en este mismo segmento.
    },
    twitter: { card: "summary_large_image", title, description },
    other: { "format-detection": "telephone=no" },
  };
}

/** Página pública de un evento publicado: /e/{slug}. */
export default function PublicInvitationPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <Suspense fallback={<InvitationSkeleton />}>
      <PublicInvitation params={params} />
    </Suspense>
  );
}

async function PublicInvitation({ params }: Pick<PageProps<"/e/[slug]">, "params">) {
  const { slug } = await params;
  const result = await getPublicInvitation(slug);

  if (result.status === "not_found") notFound();
  if (result.status === "paused") return <Unavailable />;

  const { model, requestTime } = result;
  return (
    <InvitationRenderer
      model={model}
      mode="public"
      mediaBaseUrl={mediaBaseUrl()}
      now={requestTime}
      fontClassName={templateFontClassName(model.template)}
      openRsvp={
        model.rsvp.openRsvpEnabled ? (
          <OpenRsvpForm
            action={submitOpenRsvp.bind(null, model.event.slug)}
            maxAttendees={Math.min(Math.max(model.rsvp.maxAttendees, 1), 10)}
            askMessage={model.rsvp.askMessage}
          />
        ) : undefined
      }
    />
  );
}

/** RN-45: evento pausado. Mensaje neutro, sin datos del evento. */
function Unavailable() {
  return (
    <main id="contenido" className="flex min-h-svh flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
      <h1 className="font-display text-display-md font-medium text-ink">Invitación no disponible por el momento</h1>
      <p className="max-w-md text-ink-muted">Vuelve a intentarlo más tarde o contacta a quien te envió la invitación.</p>
      <p className="mt-10 text-caption text-ink-subtle">{BRAND_NAME}</p>
    </main>
  );
}

function InvitationSkeleton() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-paper" aria-busy="true" aria-label="Cargando invitación">
      <div className="h-4 w-32 animate-pulse rounded bg-surface-sunken" />
      <div className="h-14 w-72 animate-pulse rounded bg-surface-sunken" />
      <div className="h-4 w-48 animate-pulse rounded bg-surface-sunken" />
    </div>
  );
}
