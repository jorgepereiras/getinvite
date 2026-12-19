import { splitLocal } from "@/features/events/domain/datetime";
import { type SectionConfigMap } from "../../schema/sections";
import { type RenderContext, sectionAnchor, sectionTitle } from "../context";
import { ExternalButton, Paragraphs, SectionShell } from "../primitives";
import { mediaSources } from "../section-media";
import { CopyValue } from "../copy-value";

type Props<T extends keyof SectionConfigMap> = { ctx: RenderContext; config: SectionConfigMap[T]; alt: boolean };

function ornamentOf(ctx: RenderContext) {
  return ctx.model.theme.ornaments ? ctx.model.template.style.ornament : null;
}

/** Programa: línea de tiempo con enlace a la ubicación de cada actividad. */
export function ScheduleSection({ ctx, config, alt }: Props<"schedule">) {
  const { schedule, locations } = ctx.model;
  if (schedule.length === 0) return null;
  return (
    <SectionShell id={sectionAnchor("schedule")} title={sectionTitle(ctx, "schedule", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} className="inv-muted" /> : null}
      <ol className="flex w-full flex-col gap-8">
        {schedule.map((item) => {
          const location = locations.find((l) => l.id === item.locationId);
          return (
            <li key={item.id} className="flex flex-col items-center gap-1">
              <span className="inv-display text-[1.75rem] leading-none">{splitLocal(item.startsAtLocal).time} h</span>
              <span className="text-[1.125rem] font-semibold">{item.title}</span>
              {item.description ? <span className="inv-muted whitespace-pre-line">{item.description}</span> : null}
              {location ? (
                <a href={`#ubicacion-${location.id}`} className="text-[0.9375rem] font-semibold text-(--inv-accent) underline underline-offset-4">
                  {location.name}
                </a>
              ) : null}
            </li>
          );
        })}
      </ol>
    </SectionShell>
  );
}

const LOCATION_KIND = { ceremony: "Ceremonia", reception: "Recepción" } as const;

/** Ubicaciones: tarjetas con botones a Google Maps y Waze. */
export function LocationSection({ ctx, config, alt }: Props<"location">) {
  const { locations } = ctx.model;
  if (locations.length === 0) return null;
  return (
    <SectionShell id={sectionAnchor("location")} title={sectionTitle(ctx, "location", config.title)} alt={alt} wide={locations.length > 1} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} className="inv-muted" /> : null}
      <ul className={`grid w-full gap-6 ${locations.length > 1 ? "md:grid-cols-2" : ""}`}>
        {locations.map((location) => (
          <li key={location.id} id={`ubicacion-${location.id}`} className="inv-card flex scroll-mt-6 flex-col items-center gap-3">
            {location.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011)
              <img
                {...mediaSources(ctx, location.photo)}
                sizes="(min-width: 768px) 440px, 90vw"
                alt={location.photo.alt ?? location.name}
                className="mb-2 aspect-[3/2] w-full rounded-[calc(var(--inv-radius)*0.6)] object-cover"
              />
            ) : null}
            {location.kind ? <span className="inv-label">{LOCATION_KIND[location.kind]}</span> : null}
            <span className="inv-display text-[1.5rem] leading-snug">{location.name}</span>
            <span className="inv-muted">{location.address}</span>
            {location.directions ? <span className="text-[0.9375rem] whitespace-pre-line">{location.directions}</span> : null}
            {location.mapsUrl || location.wazeUrl ? (
              <span className="mt-2 flex flex-wrap justify-center gap-3">
                {location.mapsUrl ? <ExternalButton href={location.mapsUrl}>Abrir en Google Maps</ExternalButton> : null}
                {location.wazeUrl ? (
                  <ExternalButton href={location.wazeUrl} variant="outline">
                    Abrir en Waze
                  </ExternalButton>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/**
 * Regalos (GiftRegistry): mesas de regalos y texto de lluvia de sobres.
 * Los datos bancarios NUNCA se muestran aquí (D-06): solo en enlaces personales,
 * que se implementan con la confirmación de invitados.
 */
export function GiftRegistrySection({ ctx, config, alt }: Props<"gift_registry">) {
  const { giftRegistries } = ctx.model;
  const bankAccounts = ctx.personal?.bankAccounts ?? [];
  if (giftRegistries.length === 0 && bankAccounts.length === 0 && !config.intro && !config.envelopeText) return null;
  return (
    <SectionShell id={sectionAnchor("gift_registry")} title={sectionTitle(ctx, "gift_registry", config.title)} alt={alt} ornament={ornamentOf(ctx)}>
      {config.intro ? <Paragraphs text={config.intro} /> : null}
      {giftRegistries.length > 0 ? (
        <ul className="flex w-full flex-col gap-4">
          {giftRegistries.map((registry) => (
            <li key={registry.id} className="inv-card flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
              <span className="inv-display text-[1.375rem]">{registry.name}</span>
              <ExternalButton href={registry.url} variant="outline">
                Ver mesa
              </ExternalButton>
            </li>
          ))}
        </ul>
      ) : null}
      {bankAccounts.length > 0 ? (
        <ul className="flex w-full flex-col gap-4" data-testid="bank-accounts">
          {bankAccounts.map((account) => (
            <li key={account.id} className="inv-card flex flex-col items-center gap-1">
              <span className="inv-label">{account.bankName}</span>
              <span className="font-semibold">{account.holderName}</span>
              {account.clabe ? <CopyValue label="CLABE" value={account.clabe} /> : null}
              {account.accountNumber ? <CopyValue label="Cuenta" value={account.accountNumber} /> : null}
              {account.notes ? <span className="inv-muted text-[0.9375rem]">{account.notes}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {config.envelopeText ? <Paragraphs text={config.envelopeText} className="inv-muted" /> : null}
    </SectionShell>
  );
}

/** Galería: fotos de Storage (2 variantes WebP). Sin fotos no se muestra. */
export function GallerySection({ ctx, config, alt }: Props<"gallery">) {
  const { gallery } = ctx.model.media;
  if (gallery.length === 0) return null;
  return (
    <SectionShell id={sectionAnchor("gallery")} title={sectionTitle(ctx, "gallery", config.title)} alt={alt} wide ornament={ornamentOf(ctx)}>
      <ul className="grid w-full grid-cols-2 gap-2 md:grid-cols-3">
        {gallery.map((photo, index) => (
          <li key={photo.pathSmall} className="overflow-hidden rounded-(--inv-radius)">
            {/* eslint-disable-next-line @next/next/no-img-element -- imágenes de Storage ya optimizadas (ADR-011) */}
            <img
              src={`${ctx.mediaBaseUrl}${photo.pathSmall}`}
              srcSet={`${ctx.mediaBaseUrl}${photo.pathSmall} 800w, ${ctx.mediaBaseUrl}${photo.pathLarge} 1600w`}
              sizes="(min-width: 768px) 320px, 50vw"
              width={photo.width}
              height={photo.height}
              alt={photo.alt ?? `Foto ${index + 1}`}
              loading="lazy"
              decoding="async"
              className="aspect-[4/5] h-full w-full object-cover"
            />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
