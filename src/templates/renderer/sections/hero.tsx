import { formatLocal } from "@/features/events/domain/datetime";
import { type SectionConfigMap } from "../../schema/sections";
import { EVENT_EYEBROW, type RenderContext } from "../context";
import { Ornament } from "../primitives";

/** Portada emocional (Hero): siempre primera, 100svh. Variantes por plantilla. */
export function HeroSection({ ctx, config }: { ctx: RenderContext; config: SectionConfigMap["hero"] }) {
  const { model, mediaBaseUrl } = ctx;
  const { style } = model.template;
  const eyebrow = config.eyebrow ?? EVENT_EYEBROW[model.event.type];
  const title = config.title ?? EVENT_EYEBROW[model.event.type];
  const date = formatLocal(model.event.startsAtLocal).split(" · ")[0] ?? "";
  const cover = model.media.cover;
  const coverUrl = cover ? `${mediaBaseUrl}${cover.pathLarge}` : null;
  // Variantes pregeneradas (800/1600): el teléfono descarga la ligera. Es la
  // imagen LCP de la invitación: prioridad alta y sin carga diferida.
  const coverImg = cover
    ? {
        src: coverUrl ?? undefined,
        srcSet: `${mediaBaseUrl}${cover.pathSmall} 800w, ${mediaBaseUrl}${cover.pathLarge} 1600w`,
        width: cover.width,
        height: cover.height,
        fetchPriority: "high" as const,
        decoding: "async" as const,
      }
    : null;
  const titleFont = model.theme.fonts.accent ? "inv-accent" : "inv-display";
  const onPhoto = Boolean(coverUrl) && style.heroLayout !== "arch";

  return (
    <header
      id="portada"
      className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 py-16 text-center"
    >
      {coverUrl && style.heroLayout !== "arch" ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011) */}
          <img
            {...coverImg}
            sizes="100vw"
            alt=""
            className={`absolute inset-0 h-full w-full object-cover ${model.theme.monochromeCover ? "grayscale" : ""}`}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-(--inv-overlay)" aria-hidden="true" />
        </>
      ) : null}

      {style.heroLayout === "framed" ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-4 border border-(--inv-decor) outline outline-1 outline-offset-[6px] outline-(--inv-decor) sm:inset-8" />
      ) : null}

      <div className={`relative flex max-w-3xl flex-col items-center gap-5 ${onPhoto ? "text-white" : ""}`}>
        {model.theme.ornaments && !onPhoto ? <Ornament kind={style.ornament} /> : null}
        <p className={`inv-label ${onPhoto ? "text-white/85" : ""}`}>{eyebrow}</p>

        {style.heroLayout === "arch" ? (
          <div className="relative flex w-full max-w-[min(15rem,60vw)] flex-col items-center sm:max-w-xs">
            <div className="flex aspect-[3/4] w-full items-end justify-center overflow-hidden rounded-t-full border-4 border-(--inv-surface) bg-(--inv-surface-alt) shadow-lg">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011)
                <img {...coverImg} sizes="(min-width: 640px) 320px, 60vw" alt="" className="h-full w-full object-cover" />
              ) : (
                <svg aria-hidden="true" viewBox="0 0 120 120" className="mb-10 h-28 w-28 text-(--inv-decor)" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M20 90l12-48 22 26 6-38 6 38 22-26 12 48z" />
                  <path d="M20 98h80" />
                </svg>
              )}
            </div>
          </div>
        ) : null}

        <h1 className={`${titleFont} text-[3rem] leading-[1.05] text-balance sm:text-[4.5rem] lg:text-[5.5rem]`}>
          {title}
        </h1>
        {config.subtitle ? <p className="inv-display text-[1.375rem] italic">{config.subtitle}</p> : null}
        <p className={`inv-label ${onPhoto ? "text-white/85" : ""}`}>{date}</p>
        {config.phrase ? (
          <p className={`max-w-xl whitespace-pre-line ${onPhoto ? "text-white/90" : "inv-muted"}`}>{config.phrase}</p>
        ) : null}
      </div>

      <a
        href="#contenido"
        className={`absolute bottom-8 flex flex-col items-center gap-1 text-[0.8125rem] motion-safe:animate-bounce ${onPhoto ? "text-white/80" : "inv-muted"}`}
      >
        <span className="sr-only">Ver la invitación</span>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </a>
    </header>
  );
}
