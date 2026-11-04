import { ImageResponse } from "next/og";
import { formatLocal } from "@/features/events/domain/datetime";
import { getPublicInvitation } from "@/features/public-invitation/data";
import { BRAND_NAME } from "@/lib/brand";
import { EVENT_EYEBROW } from "@/templates/renderer/context";

/** Imagen para compartir (WhatsApp y redes): 1200×630, colores de la plantilla. */
export const alt = "Invitación";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getPublicInvitation(slug);

  if (result.status !== "ok") {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#4B2142", color: "#F5EBD7", fontSize: 72 }}>
          {BRAND_NAME}
        </div>
      ),
      size,
    );
  }

  const { model } = result;
  const palette = model.theme.palette;
  const hero = model.sections.find((section) => section.type === "hero");
  const title = (hero?.type === "hero" ? hero.config.title : undefined) ?? EVENT_EYEBROW[model.event.type];
  const eyebrow = (hero?.type === "hero" ? hero.config.eyebrow : undefined) ?? EVENT_EYEBROW[model.event.type];
  const date = formatLocal(model.event.startsAtLocal).split(" · ")[0] ?? "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: palette.bg,
          color: palette.text,
          border: `18px solid ${palette.surfaceAlt}`,
          padding: 60,
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: 8, textTransform: "uppercase", color: palette.textMuted }}>{eyebrow}</div>
        <div style={{ width: 160, height: 2, background: palette.decor, margin: "28px 0" }} />
        <div style={{ fontSize: title.length > 24 ? 72 : 96, lineHeight: 1.05, color: palette.accent, maxWidth: 1000 }}>{title}</div>
        <div style={{ width: 160, height: 2, background: palette.decor, margin: "28px 0" }} />
        <div style={{ fontSize: 34, textTransform: "capitalize" }}>{date}</div>
        <div style={{ position: "absolute", bottom: 36, fontSize: 22, color: palette.textMuted }}>{BRAND_NAME}</div>
      </div>
    ),
    size,
  );
}
