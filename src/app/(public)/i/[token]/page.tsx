import type { Metadata } from "next";
import { Suspense } from "react";
import { formatLocal } from "@/features/events/domain/datetime";
import { RsvpForm } from "@/features/public-invitation/components/rsvp-form";
import { mediaBaseUrl } from "@/features/public-invitation/data";
import { allowInvitationView, getGroupInvitation, registerInvitationOpen, TOKEN_PATTERN } from "@/features/public-invitation/group";
import { passQrDataUrl } from "@/features/public-invitation/pass";
import { submitGuestRsvp } from "@/features/public-invitation/rsvp-actions";
import { BRAND_NAME } from "@/lib/brand";
import { templateFontClassName } from "@/templates/fonts";
import { invitationTitle } from "@/templates/renderer/context";
import { InvitationRenderer } from "@/templates/renderer/invitation-renderer";

/** Enlaces personales: nunca se indexan (RN-46) y no envían el token como referer (next.config). */
const NO_INDEX: Metadata["robots"] = { index: false, follow: false, googleBot: { index: false, follow: false } };

export async function generateMetadata({ params }: PageProps<"/i/[token]">): Promise<Metadata> {
  const { token } = await params;
  const result = TOKEN_PATTERN.test(token) ? await getGroupInvitation(token) : null;
  if (!result || result.status !== "ok") return { title: { absolute: `Invitación · ${BRAND_NAME}` }, robots: NO_INDEX };
  const title = invitationTitle(result.model);
  return {
    title: { absolute: title },
    description: `Invitación para ${result.group.name}`,
    robots: NO_INDEX,
    openGraph: {
      type: "website",
      locale: "es_MX",
      siteName: BRAND_NAME,
      title,
      description: `Invitación para ${result.group.name}`,
      images: [`/e/${result.model.event.slug}/opengraph-image`],
    },
    other: { "format-detection": "telephone=no" },
  };
}

/** I-01 Enlace personal de un grupo: invitación + saludo + confirmación (F-10, F-11). */
export default function GroupInvitationPage({ params }: PageProps<"/i/[token]">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <GroupInvitation params={params} />
    </Suspense>
  );
}

async function GroupInvitation({ params }: Pick<PageProps<"/i/[token]">, "params">) {
  const { token } = await params;
  // Frena la enumeración de tokens: visitas por IP (clave HMAC, sin IP en claro).
  if (!(await allowInvitationView())) return <Neutral title="Demasiadas solicitudes" text="Espera unos minutos y vuelve a abrir tu invitación." />;

  const result = await getGroupInvitation(token);
  if (result.status === "not_found") {
    return <Neutral title="Este enlace no es válido" text="Puede que haya cambiado. Contacta a los anfitriones para que te compartan el enlace vigente." />;
  }
  if (result.status === "paused") {
    return <Neutral title="Invitación no disponible por el momento" text="Vuelve a intentarlo más tarde o contacta a quien te envió la invitación." />;
  }

  await registerInvitationOpen(token);
  const { model, group, guests, rsvp, bankAccounts, passToken, requestTime } = result;
  // Mismo archivo público del evento: no incluye el token ni datos del grupo.
  const calendarHref = `/e/${model.event.slug}/calendario.ics`;
  const deadlineLabel = model.event.rsvpDeadlineLocal ? (formatLocal(model.event.rsvpDeadlineLocal).split(" · ")[0] ?? null) : null;

  return (
    <InvitationRenderer
      model={model}
      mode="public"
      mediaBaseUrl={mediaBaseUrl()}
      now={requestTime}
      fontClassName={templateFontClassName(model.template)}
      calendarHref={calendarHref}
      personal={{
        groupName: group.name,
        passes: group.passes,
        bankAccounts,
        rsvp: (
          <RsvpForm
            action={submitGuestRsvp.bind(null, token)}
            guests={guests}
            passes={group.passes}
            groupName={group.name}
            askMessage={rsvp.askMessage}
            askDietary={rsvp.askDietary}
            closed={rsvp.closed}
            respondedAt={rsvp.respondedAt}
            initialMessage={rsvp.message}
            deadlineLabel={deadlineLabel}
            calendarHref={calendarHref}
            passQr={passToken ? await passQrDataUrl(passToken) : null}
          />
        ),
      }}
    />
  );
}

/** I-03 / I-04: pantalla neutra, sin datos del evento. */
function Neutral({ title, text }: { title: string; text: string }) {
  return (
    <main id="contenido" className="flex min-h-svh flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
      <span aria-hidden="true" className="text-4xl">
        ✉
      </span>
      <h1 className="font-display text-display-md font-medium text-ink">{title}</h1>
      <p className="max-w-md text-ink-muted">{text}</p>
      <p className="mt-10 text-caption text-ink-subtle">{BRAND_NAME}</p>
    </main>
  );
}

function Skeleton() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-paper" aria-busy="true" aria-label="Cargando invitación">
      <div className="h-4 w-32 animate-pulse rounded bg-surface-sunken" />
      <div className="h-14 w-72 animate-pulse rounded bg-surface-sunken" />
      <div className="h-4 w-48 animate-pulse rounded bg-surface-sunken" />
    </div>
  );
}
