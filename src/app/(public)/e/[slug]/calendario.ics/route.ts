import { buildEventIcs, icsFileName } from "@/features/public-invitation/domain/ics";
import { getPublicInvitation } from "@/features/public-invitation/data";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { invitationTitle } from "@/templates/renderer/context";

/**
 * "Agregar a mi calendario" (UX-04): /e/{slug}/calendario.ics.
 * Se genera desde la invitación publicada (los mismos datos públicos que /e/{slug});
 * nunca incluye datos de un grupo. Evento inexistente o pausado → 404 neutro.
 */
export async function GET(_request: Request, { params }: RouteContext<"/e/[slug]/calendario.ics">) {
  const { slug } = await params;
  const result = await getPublicInvitation(slug);
  if (result.status !== "ok") {
    return new Response("No encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });
  }

  const { model } = result;
  const url = new URL(`/e/${model.event.slug}`, publicEnv.siteUrl).toString();
  const location = model.locations[0] ?? null;
  const ics = buildEventIcs({
    uid: `${model.event.slug}@${publicEnv.siteUrl.host}`,
    title: invitationTitle(model),
    startsAt: model.event.startsAt,
    startsAtLocal: model.event.startsAtLocal,
    scheduleLocal: model.schedule.map((item) => item.startsAtLocal),
    location: location ? { name: location.name, address: location.address } : null,
    url,
    productName: BRAND_NAME,
    now: new Date(result.requestTime),
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsFileName(model.event.slug)}"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
