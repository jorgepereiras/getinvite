import { type CSSProperties, type ReactNode } from "react";
import { type InvitationModel } from "../schema/invitation";
import { type ParsedSection } from "../schema/sections";
import { type PersonalContext, type RenderContext, type RenderMode, sectionAnchor } from "./context";
import { FloatingNavReveal } from "./floating-nav-reveal";
import { SectionBoundary } from "./section-boundary";
import { CoupleOrHostSection, DressCodeSection, EventDetailsSection, IntroSection, StorySection } from "./sections/content";
import { CountdownSection, FooterSection, RsvpSection } from "./sections/closing";
import { ImportantPeopleSection, LodgingSection, QuoteSection, SocialSection, VideoSection } from "./sections/extras";
import { HeroSection } from "./sections/hero";
import { GallerySection, GiftRegistrySection, LocationSection, ScheduleSection } from "./sections/logistics";

/**
 * Renderizador de invitaciones (ADR-007, ADR-028). Un componente por tipo de
 * sección; la plantilla solo cambia tokens y variantes de presentación.
 * No importa APIs de Next: es reutilizable en la página pública, la vista
 * previa, las demostraciones y las pruebas.
 */
export function InvitationRenderer({
  model,
  mode,
  mediaBaseUrl,
  now,
  fontClassName = "",
  banner,
  personal,
  openRsvp,
  calendarHref,
}: {
  model: InvitationModel;
  mode: RenderMode;
  mediaBaseUrl: string;
  now: number | null;
  fontClassName?: string;
  /** Aviso superior (vista previa, demostración). */
  banner?: ReactNode;
  /** Enlace personal del grupo (saludo, confirmación, datos bancarios). */
  personal?: PersonalContext;
  /** Formulario de confirmación abierta (solo /e/{slug}, F-13). */
  openRsvp?: ReactNode;
  /** Archivo .ics del evento (UX-04): solo en las páginas públicas. */
  calendarHref?: string;
}) {
  const ctx: RenderContext = { model, mode, mediaBaseUrl, now, personal, openRsvp, calendarHref };
  const { style } = model.template;
  const hero = model.sections.find((section) => section.type === "hero");
  const footer = model.sections.find((section) => section.type === "footer");
  const body = model.sections.filter((section) => section.type !== "hero" && section.type !== "footer");
  const navTargets = (["schedule", "location", "rsvp"] as const).filter((type) =>
    body.some((section) => section.type === type),
  );

  return (
    <div
      data-invitation
      data-template={model.template.id}
      data-template-version={model.template.version}
      data-card={style.cardStyle}
      data-button={style.buttonShape}
      data-heading={style.headingCase}
      data-heading-italic={String(style.headingItalic)}
      className={`relative min-h-svh ${fontClassName}`}
      style={model.theme.cssVars as CSSProperties}
    >
      {banner}
      {hero ? <Section section={hero} ctx={ctx} alt={false} /> : null}
      {/* Secciones a todo el ancho (fondos alternos); cada una limita su ancho de lectura. */}
      <main id="contenido">
        {personal ? <Greeting personal={personal} /> : null}
        {body.map((section, index) => (
          <Section key={section.id} section={section} ctx={ctx} alt={index % 2 === 1} />
        ))}
      </main>
      {footer ? <Section section={footer} ctx={ctx} alt={false} /> : null}
      {navTargets.length > 0 ? <FloatingNav targets={navTargets} /> : null}
    </div>
  );
}

/** Saludo personal (I-01): nombre del grupo y lugares reservados. */
function Greeting({ personal }: { personal: PersonalContext }) {
  return (
    <section aria-label="Tu invitación" className="inv-section px-5 text-center" data-testid="group-greeting">
      <div className="mx-auto flex max-w-[640px] flex-col items-center gap-2">
        <p className="inv-label">Con cariño para</p>
        <p className="inv-display text-[2rem] leading-tight text-balance">{personal.groupName}</p>
        <p className="inv-muted">
          Hemos reservado {personal.passes} {personal.passes === 1 ? "lugar" : "lugares"} en tu honor
        </p>
      </div>
    </section>
  );
}

function Section({ section, ctx, alt }: { section: ParsedSection; ctx: RenderContext; alt: boolean }) {
  return <SectionBoundary sectionType={section.type}>{renderSection(section, ctx, alt)}</SectionBoundary>;
}

function renderSection(section: ParsedSection, ctx: RenderContext, alt: boolean): ReactNode {
  switch (section.type) {
    case "hero":
      return <HeroSection ctx={ctx} config={section.config} />;
    case "couple_or_host":
      return <CoupleOrHostSection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
    case "intro":
      return <IntroSection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
    case "story":
      return <StorySection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
    case "countdown":
      return <CountdownSection ctx={ctx} config={section.config} alt={alt} />;
    case "event_details":
      return <EventDetailsSection ctx={ctx} config={section.config} alt={alt} />;
    case "schedule":
      return <ScheduleSection ctx={ctx} config={section.config} alt={alt} />;
    case "location":
      return <LocationSection ctx={ctx} config={section.config} alt={alt} />;
    case "dress_code":
      return <DressCodeSection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
    case "gallery":
      return <GallerySection ctx={ctx} config={section.config} alt={alt} />;
    case "gift_registry":
      return <GiftRegistrySection ctx={ctx} config={section.config} alt={alt} />;
    case "rsvp":
      return <RsvpSection ctx={ctx} config={section.config} alt={alt} />;
    case "important_people":
      return <ImportantPeopleSection ctx={ctx} config={section.config} alt={alt} />;
    case "lodging":
      return <LodgingSection ctx={ctx} config={section.config} alt={alt} />;
    case "quote":
      return <QuoteSection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
    case "social":
      return <SocialSection ctx={ctx} config={section.config} alt={alt} />;
    case "video":
      return <VideoSection ctx={ctx} config={section.config} alt={alt} />;
    case "footer":
      return <FooterSection ctx={ctx} config={section.config} alt={alt} media={section.media} />;
  }
}

const NAV_LABELS = { schedule: "Programa", location: "Ubicación", rsvp: "Confirmar" } as const;

/** Navegación flotante (invitation-themes.md §1.1), solo con secciones presentes. */
function FloatingNav({ targets }: { targets: (keyof typeof NAV_LABELS)[] }) {
  return (
    <FloatingNavReveal>
      <ul className="flex gap-1 rounded-full border border-(--inv-line) bg-(--inv-surface)/95 p-1 shadow-lg backdrop-blur">
        {targets.map((target) => (
          <li key={target}>
            <a
              href={`#${sectionAnchor(target)}`}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-[0.9375rem] font-semibold ${
                target === "rsvp" ? "bg-(--inv-accent) text-(--inv-accent-contrast)" : ""
              }`}
            >
              {NAV_LABELS[target]}
            </a>
          </li>
        ))}
      </ul>
    </FloatingNavReveal>
  );
}

export type { RenderMode };
export { type InvitationModel };
