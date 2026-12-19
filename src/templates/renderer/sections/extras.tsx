import { type InvitationMedia, type SectionMedia } from "../../schema/media";
import { parseVideoUrl } from "../../schema/links";
import { type SectionConfigMap } from "../../schema/sections";
import { CopyValue } from "../copy-value";
import { type RenderContext, sectionAnchor, sectionTitle } from "../context";
import { ExternalButton, Paragraphs, SectionShell } from "../primitives";
import { mediaSources, SectionBackground, TemplateBackdrop } from "../section-media";
import { VideoPlayer } from "../video-player";

/** Secciones de MP+2 (ADR-037). Sin contenido, ninguna se muestra. */
type Props<T extends keyof SectionConfigMap> = { ctx: RenderContext; config: SectionConfigMap[T]; alt: boolean };

function ornamentOf(ctx: RenderContext) {
  return ctx.model.theme.ornaments ? ctx.model.template.style.ornament : null;
}

/** Personas importantes: foto, nombre, rol y frase. */
export function ImportantPeopleSection({ ctx, config, alt }: Props<"important_people">) {
  const { people } = ctx.model;
  if (people.length === 0) return null;
  return (
    <SectionShell id={sectionAnchor("important_people")} title={sectionTitle(ctx, "important_people", config.title)} alt={alt} wide={people.length > 2} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} className="inv-muted" /> : null}
      <ul className="flex w-full flex-wrap justify-center gap-x-6 gap-y-10">
        {people.map((person) => (
          <li key={person.id} className="flex w-[calc(50%-0.75rem)] max-w-56 flex-col items-center gap-2">
            <Portrait ctx={ctx} name={person.name} photo={person.photo} />
            <span className="inv-display mt-1 text-[1.25rem] leading-snug text-balance">{person.name}</span>
            {person.role ? <span className="inv-label">{person.role}</span> : null}
            {person.phrase ? <span className="inv-muted text-[0.9375rem] text-pretty whitespace-pre-line">{person.phrase}</span> : null}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function Portrait({ ctx, name, photo }: { ctx: RenderContext; name: string; photo?: InvitationMedia | null }) {
  const frame = "size-32 rounded-full border-2 border-(--inv-decor) sm:size-40";
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011)
    return <img {...mediaSources(ctx, photo)} sizes="160px" alt={photo.alt ?? name} className={`${frame} object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`${frame} inv-display grid place-items-center bg-(--inv-surface) text-[2.5rem] text-(--inv-accent)`}>
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}

/** Hospedaje: hoteles sugeridos con sus datos de reservación. */
export function LodgingSection({ ctx, config, alt }: Props<"lodging">) {
  const { lodgings } = ctx.model;
  if (lodgings.length === 0) return null;
  return (
    <SectionShell id={sectionAnchor("lodging")} title={sectionTitle(ctx, "lodging", config.title)} alt={alt} wide={lodgings.length > 1} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} className="inv-muted" /> : null}
      <ul className={`grid w-full gap-6 ${lodgings.length > 1 ? "md:grid-cols-2" : ""}`}>
        {lodgings.map((hotel) => (
          <li key={hotel.id} className="inv-card flex flex-col items-center gap-2">
            <span className="inv-display text-[1.5rem] leading-snug">{hotel.name}</span>
            {hotel.address ? <span className="inv-muted">{hotel.address}</span> : null}
            {hotel.distanceNote ? <span className="text-[0.9375rem]">{hotel.distanceNote}</span> : null}
            {hotel.priceNote ? <span className="text-[0.9375rem] font-semibold">{hotel.priceNote}</span> : null}
            {hotel.discountCode ? <CopyValue label="Código de convenio" value={hotel.discountCode} /> : null}
            {hotel.bookingUrl || hotel.phone ? (
              <span className="mt-2 flex flex-wrap justify-center gap-3">
                {hotel.bookingUrl ? <ExternalButton href={hotel.bookingUrl}>Reservar</ExternalButton> : null}
                {hotel.phone ? (
                  <a href={`tel:${hotel.phone.replace(/[^0-9+]/g, "")}`} className="inv-button inv-button-outline">
                    Llamar al {hotel.phone}
                  </a>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/** Frase destacada sobre la foto de fondo o la ilustración del estilo. */
export function QuoteSection({ ctx, config, alt, media }: Props<"quote"> & { media: SectionMedia }) {
  if (!config.text) return null;
  const photo = media.background?.[0];
  const ornament = ornamentOf(ctx);
  return (
    <SectionShell
      id={sectionAnchor("quote")}
      alt={alt}
      ornament={null}
      onPhoto={Boolean(photo)}
      backdrop={photo ? <SectionBackground ctx={ctx} photo={photo} /> : ornament ? <TemplateBackdrop kind={ornament} /> : undefined}
    >
      <figure className="flex flex-col items-center gap-5 py-10 sm:py-16">
        <blockquote>
          <Paragraphs text={config.text} className="inv-display text-[1.75rem] leading-snug text-balance sm:text-[2.25rem]" />
        </blockquote>
        {config.author ? <figcaption className="text-[1rem] font-semibold">{config.author}</figcaption> : null}
      </figure>
    </SectionShell>
  );
}

/** Instagram y hashtag: solo un enlace; no se carga contenido de Instagram. */
export function SocialSection({ ctx, config, alt }: Props<"social">) {
  if (!config.instagram && !config.hashtag) return null;
  return (
    <SectionShell id={sectionAnchor("social")} title={sectionTitle(ctx, "social", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.text ? <Paragraphs text={config.text} /> : null}
      {config.hashtag ? (
        <div className="inv-card flex flex-col items-center gap-3">
          <span className="inv-display text-[1.5rem] break-all">#{config.hashtag}</span>
          <CopyValue label="hashtag" value={`#${config.hashtag}`} showValue={false} />
        </div>
      ) : null}
      {config.instagram ? (
        <ExternalButton href={`https://www.instagram.com/${config.instagram}/`} variant="outline">
          @{config.instagram} en Instagram
        </ExternalButton>
      ) : null}
    </SectionShell>
  );
}

/** Video de YouTube o Vimeo. */
export function VideoSection({ ctx, config, alt }: Props<"video">) {
  const video = config.url ? parseVideoUrl(config.url) : null;
  if (!video) return null;
  const title = sectionTitle(ctx, "video", config.title);
  return (
    <SectionShell id={sectionAnchor("video")} title={title} alt={alt} ornament={ornamentOf(ctx)}>
      {config.text ? <Paragraphs text={config.text} /> : null}
      <VideoPlayer video={video} title={title} />
    </SectionShell>
  );
}
