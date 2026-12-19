import { formatLocal } from "@/features/events/domain/datetime";
import { BRAND_NAME } from "@/lib/brand";
import { type SectionMedia } from "../../schema/media";
import { type SectionConfigMap } from "../../schema/sections";
import { EVENT_EYEBROW, type RenderContext, sectionAnchor, sectionTitle } from "../context";
import { Ornament, Paragraphs, SectionShell } from "../primitives";
import { SectionPhotos, TemplateBackdrop } from "../section-media";
import { CountdownClock } from "./countdown";

type Props<T extends keyof SectionConfigMap> = { ctx: RenderContext; config: SectionConfigMap[T]; alt: boolean };

function ornamentOf(ctx: RenderContext) {
  return ctx.model.theme.ornaments ? ctx.model.template.style.ornament : null;
}

/** Cuenta regresiva hacia el inicio del evento (RN-26). */
export function CountdownSection({ ctx, config, alt }: Props<"countdown">) {
  const { event } = ctx.model;
  return (
    <SectionShell id={sectionAnchor("countdown")} title={sectionTitle(ctx, "countdown", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      <CountdownClock
        startsAt={event.startsAt}
        label={`Cuenta regresiva para el ${formatLocal(event.startsAtLocal)}`}
        zeroMessage={config.zeroMessage ?? "¡Hoy es el gran día!"}
        afterMessage={config.afterMessage ?? "Gracias por acompañarnos"}
      />
    </SectionShell>
  );
}

/**
 * Confirmación (RSVP). En esta iteración muestra la fecha límite y cómo
 * confirmar; el formulario llegará con los enlaces personales (F-11).
 */
export function RsvpSection({ ctx, config, alt }: Props<"rsvp">) {
  const { event } = ctx.model;
  const deadline = event.rsvpDeadlineLocal ? formatLocal(event.rsvpDeadlineLocal).split(" · ")[0] : null;
  const closed = ctx.now !== null && event.rsvpDeadline ? new Date(event.rsvpDeadline).getTime() <= ctx.now : false;

  if (ctx.personal) {
    return (
      <SectionShell id={sectionAnchor("rsvp")} title={sectionTitle(ctx, "rsvp", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
        {config.intro ? <Paragraphs text={config.intro} /> : null}
        {ctx.personal.rsvp}
      </SectionShell>
    );
  }

  return (
    <SectionShell id={sectionAnchor("rsvp")} title={sectionTitle(ctx, "rsvp", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} /> : null}
      <div className="inv-card flex w-full max-w-md flex-col items-center gap-3">
        {closed ? (
          <p>El periodo de confirmación terminó. Si necesitas un cambio, contacta a los anfitriones.</p>
        ) : (
          <>
            {deadline ? (
              <p>
                Confirma antes del <strong className="first-letter:uppercase">{deadline}</strong>
              </p>
            ) : null}
            {ctx.openRsvp ? null : (
              <p className="inv-muted">
                {ctx.mode === "public"
                  ? "Usa el enlace personal que recibiste de los anfitriones para confirmar."
                  : ctx.model.rsvp.openRsvpEnabled
                    ? "Aquí tus invitados confirmarán desde su enlace personal. Quien abra el enlace general verá un formulario y su respuesta quedará por revisar."
                    : "Aquí tus invitados confirmarán desde su enlace personal."}
              </p>
            )}
          </>
        )}
      </div>
      {!closed && ctx.openRsvp ? ctx.openRsvp : null}
    </SectionShell>
  );
}

/** Cierre (Footer): siempre último, con su foto o la ilustración del estilo. */
export function FooterSection({ ctx, config, media }: Props<"footer"> & { media: SectionMedia }) {
  const { model } = ctx;
  const hero = model.sections.find((section) => section.type === "hero");
  const names = (hero?.type === "hero" ? hero.config.title : undefined) ?? EVENT_EYEBROW[model.event.type];
  const date = formatLocal(model.event.startsAtLocal).split(" · ")[0] ?? "";
  const titleFont = model.theme.fonts.accent ? "inv-accent" : "inv-display";

  return (
    <footer id={sectionAnchor("footer")} className="inv-section inv-alt relative px-5 text-center">
      {model.theme.ornaments && !media.photos?.length ? <TemplateBackdrop kind={model.template.style.ornament} /> : null}
      <div className="relative mx-auto flex max-w-[640px] flex-col items-center gap-4">
        <SectionPhotos ctx={ctx} photos={media.photos} />
        {model.theme.ornaments ? <Ornament kind={model.template.style.ornament} /> : null}
        {config.closingMessage ? <Paragraphs text={config.closingMessage} className="inv-display text-[1.375rem] italic" /> : null}
        <p className={`${titleFont} text-[2.5rem] leading-tight`}>{config.signature ?? names}</p>
        <p className="inv-label first-letter:uppercase">{date}</p>
        <p className="inv-muted mt-10 text-[0.75rem]">Invitación creada con {BRAND_NAME}</p>
      </div>
    </footer>
  );
}
