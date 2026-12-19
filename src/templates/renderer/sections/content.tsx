import { formatLocal, timezoneLabel } from "@/features/events/domain/datetime";
import { type SectionMedia } from "../../schema/media";
import { type SectionConfigMap } from "../../schema/sections";
import { type RenderContext, sectionAnchor, sectionTitle } from "../context";
import { Paragraphs, SectionShell } from "../primitives";
import { SectionBackground, SectionPhotos, TemplateBackdrop } from "../section-media";

type Props<T extends keyof SectionConfigMap> = { ctx: RenderContext; config: SectionConfigMap[T]; alt: boolean };
type WithMedia = { media: SectionMedia };

function ornamentOf(ctx: RenderContext) {
  return ctx.model.theme.ornaments ? ctx.model.template.style.ornament : null;
}

/** Anfitriones (CoupleOrHost). Sin elementos no se muestra. */
export function CoupleOrHostSection({ ctx, config, alt, media }: Props<"couple_or_host"> & WithMedia) {
  if (config.items.length === 0 && !media.photos?.length) return null;
  return (
    <SectionShell id={sectionAnchor("couple_or_host")} title={sectionTitle(ctx, "couple_or_host", config.title)} alt={alt} wide={config.items.length >= 4} ornament={ornamentOf(ctx)}>
      <SectionPhotos ctx={ctx} photos={media.photos} />
      <ul className={`grid w-full gap-8 ${config.items.length >= 4 ? "sm:grid-cols-2" : ""}`}>
        {config.items.map((item, index) => (
          <li key={index} className="flex flex-col gap-2">
            {item.role ? <span className="inv-label">{item.role}</span> : null}
            <span className="inv-display text-[1.5rem] leading-snug whitespace-pre-line">{item.names}</span>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/** Introducción: mensaje de bienvenida sobre la foto de fondo o, si no hay, la ilustración del estilo. */
export function IntroSection({ ctx, config, alt, media }: Props<"intro"> & WithMedia) {
  if (!config.text) return null;
  const photo = media.background?.[0];
  const ornament = ornamentOf(ctx);
  return (
    <SectionShell
      id={sectionAnchor("intro")}
      title={config.title}
      alt={alt}
      ornament={config.title ? ornament : null}
      onPhoto={Boolean(photo)}
      backdrop={photo ? <SectionBackground ctx={ctx} photo={photo} /> : ornament ? <TemplateBackdrop kind={ornament} /> : undefined}
    >
      <Paragraphs text={config.text} className="inv-display text-[1.375rem] leading-relaxed italic" />
    </SectionShell>
  );
}

/** Historia con línea de tiempo opcional. */
export function StorySection({ ctx, config, alt, media }: Props<"story"> & WithMedia) {
  if (!config.text && config.milestones.length === 0 && !media.photos?.length) return null;
  return (
    <SectionShell id={sectionAnchor("story")} title={sectionTitle(ctx, "story", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.text ? <Paragraphs text={config.text} /> : null}
      <SectionPhotos ctx={ctx} photos={media.photos} />
      {config.milestones.length > 0 ? (
        <ol className="flex w-full flex-col gap-6 border-l border-(--inv-decor) pl-6 text-left">
          {config.milestones.map((milestone, index) => (
            <li key={index} className="relative">
              <span aria-hidden="true" className="absolute top-2 -left-[29px] size-2.5 rounded-full bg-(--inv-accent)" />
              {milestone.date ? <span className="inv-label block">{milestone.date}</span> : null}
              <span className="whitespace-pre-line">{milestone.text}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </SectionShell>
  );
}

/** Fecha y hora (EventDetails): datos del evento + nota opcional. */
export function EventDetailsSection({ ctx, config, alt }: Props<"event_details">) {
  const { event } = ctx.model;
  const formatted = formatLocal(event.startsAtLocal);
  const [day = "", time = ""] = formatted.split(" · ");
  const [weekday, ...rest] = day.split(", ");
  return (
    <SectionShell id={sectionAnchor("event_details")} title={sectionTitle(ctx, "event_details", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      <div className="inv-card flex w-full max-w-sm flex-col items-center gap-2">
        <span className="inv-label">{weekday}</span>
        <span className="inv-display text-[2.25rem] leading-tight first-letter:uppercase">{rest.join(", ")}</span>
        {time ? <span className="text-[1.25rem] font-semibold">{time} h</span> : null}
        <span className="inv-muted text-[0.9375rem]">Hora de {timezoneLabel(event.timezone)}</span>
      </div>
      {ctx.calendarHref ? (
        <a href={ctx.calendarHref} download className="inv-button inv-button-outline" data-testid="add-to-calendar">
          Agregar a mi calendario
        </a>
      ) : null}
      {config.note ? <Paragraphs text={config.note} className="inv-muted" /> : null}
    </SectionShell>
  );
}

const DRESS_CODES: Record<NonNullable<SectionConfigMap["dress_code"]["code"]>, string> = {
  formal: "Formal",
  black_tie: "Etiqueta rigurosa",
  cocktail: "Cóctel",
  smart_casual: "Casual elegante",
  other: "Código especial",
};

/** Vestimenta: código, descripción y colores sugeridos/reservados. */
export function DressCodeSection({ ctx, config, alt, media }: Props<"dress_code"> & WithMedia) {
  const empty = !config.code && !config.description && config.suggestedColors.length === 0 && config.avoidColors.length === 0 && !media.photos?.length;
  if (empty) return null;
  return (
    <SectionShell id={sectionAnchor("dress_code")} title={sectionTitle(ctx, "dress_code", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.code ? <p className="inv-display text-[2rem]">{DRESS_CODES[config.code]}</p> : null}
      {config.description ? <Paragraphs text={config.description} /> : null}
      <SectionPhotos ctx={ctx} photos={media.photos} />
      <ColorList label="Colores sugeridos" colors={config.suggestedColors} />
      <ColorList label="Colores reservados" colors={config.avoidColors} crossed />
    </SectionShell>
  );
}

function ColorList({
  label,
  colors,
  crossed = false,
}: {
  label: string;
  colors: SectionConfigMap["dress_code"]["suggestedColors"];
  crossed?: boolean;
}) {
  if (colors.length === 0) return null;
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="inv-label">{label}</span>
      <ul className="flex flex-wrap justify-center gap-4">
        {colors.map((color) => (
          <li key={color.hex + color.name} className="flex flex-col items-center gap-1.5">
            {/* Color validado como #RRGGBB por el esquema: nunca CSS arbitrario. */}
            <span
              aria-hidden="true"
              className="relative size-11 rounded-full border border-(--inv-line)"
              style={{ backgroundColor: color.hex }}
            >
              {crossed ? <span className="absolute inset-0 m-auto h-0.5 w-12 -rotate-45 bg-(--inv-text)" /> : null}
            </span>
            <span className="text-[0.875rem]">
              {crossed ? <span className="sr-only">Evitar: </span> : null}
              {color.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
