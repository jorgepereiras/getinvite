"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LocationsManager } from "@/features/events/components/locations-manager";
import { formatLocal } from "@/features/events/domain/datetime";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils/cn";
import { defaultTemplateFor, getTemplate, sectionMediaLimits, type TemplateManifest, templatesFor } from "@/templates/registry";
import { MEDIA_SLOTS } from "@/templates/schema/media";
import { type SectionType } from "@/templates/schema/sections";
import { themeConfigSchema } from "@/templates/schema/theme";
import type { EditorData } from "../data";
import { bySortOrder, type Draft, type DraftSection, isFixedSection, moveSection } from "../domain/draft";
import { SECTION_HELP, sectionLabel, summarizeSection } from "../domain/section-guide";
import { type EditorView, parseView, viewQuery } from "../domain/view";
import { ContentPanel } from "./content-panel";
import { DesignPanel } from "./design-panel";
import { EditorIcon, GLYPH, SETTING_GLYPH } from "./editor-icons";
import { BackButton, PanelHeading } from "./fields";
import { LodgingEditor, PeopleEditor } from "./guest-info-editors";
import { GiftEditors, ScheduleEditor } from "./list-editors";
import { type MediaActions, MediaPanel } from "./media-panel";
import { PhotoField, type PhotoLibrary } from "./photo-field";
import { PreviewFrame } from "./preview-frame";
import { type PublishBlocker, PublishButton } from "./publish-button";
import { SectionInspector } from "./section-inspector";
import { SectionMediaPanel } from "./section-media-panel";
import { SettingsPanel, type SettingsProps } from "./settings-panel";
import { useDraft } from "./use-draft";
import { confirmLeaveForm, useUnsavedGuard } from "./use-unsaved-guard";

type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export type EditorActions = {
  save: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  setTemplate: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  publish: (eventId: string) => Promise<ActionResult<{ publishedAt: string }>>;
  media: MediaActions;
  schedule: { save: FormAction; remove: FormAction };
  gifts: { saveRegistry: FormAction; removeRegistry: FormAction; saveAccount: FormAction; removeAccount: FormAction };
  locations: { create: FormAction; update: FormAction; remove: FormAction };
  people: { save: FormAction; remove: FormAction; reorder: (input: unknown) => Promise<ActionResult> };
  lodgings: { save: FormAction; remove: FormAction };
};

const MODES = [
  { mode: "content", label: "Contenido", icon: GLYPH.content, view: { mode: "content", section: null } },
  { mode: "design", label: "Diseño", icon: GLYPH.design, view: { mode: "design" } },
  { mode: "settings", label: "Ajustes", icon: GLYPH.settings, view: { mode: "settings", setting: null } },
] as const satisfies { mode: EditorView["mode"]; label: string; icon: string; view: EditorView }[];

function draftFrom(data: EditorData): Draft {
  const theme = themeConfigSchema.safeParse(data.theme ?? {});
  return {
    templateId: data.access.event.templateId ?? defaultTemplateFor(data.access.event.type).id,
    theme: theme.success ? theme.data : themeConfigSchema.parse({}),
    sections: data.sections.map((section) => ({
      id: section.id,
      type: section.type,
      isVisible: section.isVisible,
      sortOrder: section.sortOrder,
      config: (section.config && typeof section.config === "object" ? section.config : {}) as Record<string, unknown>,
    })),
  };
}

/**
 * P-09 Editor de invitación (ADR-029, ADR-036), a pantalla completa.
 * Contenido (qué dice), Diseño (cómo se ve) y Ajustes (datos y reglas del evento).
 * Lo escrito se guarda solo en el BORRADOR; los invitados lo ven al publicar.
 */
export function InvitationEditor({
  data,
  actions,
  settings,
  eventHref,
  previewSrc,
  fontClassName,
}: {
  data: EditorData;
  actions: EditorActions;
  settings: SettingsProps;
  eventHref: string;
  previewSrc: string;
  /** Variables de las fuentes de todos los estilos del tipo de evento. */
  fontClassName: string;
}) {
  const router = useRouter();
  const { event } = data.access;
  const view = parseView(useSearchParams());
  const openType = view.mode === "content" ? view.section : null;

  const server = useMemo(() => draftFrom(data), [data]);
  const { draft, version, errors, dirty, saving, problem, canUndo, change, undo, flush, reload, acceptVersion } = useDraft({
    server,
    serverVersion: data.version,
    eventId: event.id,
    save: actions.save,
    setTemplate: actions.setTemplate,
  });
  const template = getTemplate(draft.templateId) ?? defaultTemplateFor(event.type);

  const [seeing, setSeeing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  useUnsavedGuard({ dirty, flush, container: panelRef });

  const go = (next: EditorView) => {
    if (!confirmLeaveForm(panelRef.current)) return;
    setSeeing(false);
    setNotice(null);
    void flush();
    const query = viewQuery(next);
    if (query !== window.location.search) window.history.pushState(null, "", window.location.pathname + query);
  };
  const openSection = (section: SectionType) => go({ mode: "content", section });

  // Al cambiar de vista, el panel empieza arriba y recibe el foco (lectores de pantalla).
  const viewKey = viewQuery(view);
  const shownView = useRef(viewKey);
  useEffect(() => {
    if (shownView.current === viewKey) return;
    shownView.current = viewKey;
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus({ preventScroll: true });
  }, [viewKey]);

  // Las fotos se guardan al momento, fuera del borrador: salen de los datos del servidor.
  const sectionMedia = useMemo(() => {
    const byId = new Map(data.media.map((item) => [item.id, item]));
    return new Map(
      data.sections.map((section) => [
        section.id,
        Object.fromEntries(
          MEDIA_SLOTS.map((slot) => [slot, (section.mediaIds[slot] ?? []).map((id) => byId.get(id)).filter((item) => item !== undefined)]),
        ),
      ]),
    );
  }, [data.media, data.sections]);

  const previewPayload = useMemo(() => {
    const base = (data.previewPayload ?? {}) as Record<string, unknown> & { event?: Record<string, unknown> };
    return {
      ...base,
      event: { ...(base.event ?? {}), templateId: draft.templateId, theme: draft.theme },
      sections: draft.sections.map((section) => ({ ...section, schemaVersion: 1, media: sectionMedia.get(section.id) })),
    };
  }, [data.previewPayload, draft, sectionMedia]);

  const labels = {
    date: formatLocal(event.startsAtLocal),
    deadline: event.rsvpDeadlineLocal ? (formatLocal(event.rsvpDeadlineLocal).split(" · ")[0] ?? null) : null,
  };
  const summaries = new Map(draft.sections.map((section) => [section.id, summarizeSection(section, data, labels)]));

  const ordered = bySortOrder(draft.sections);
  const selected = draft.sections.find((section) => section.type === openType) ?? null;
  const updateSection = (id: string, patch: Partial<DraftSection>, key = `${id}:${Object.keys(patch).join()}`) =>
    change(key, (current) => ({
      ...current,
      sections: current.sections.map((section) => (section.id === id ? { ...section, ...patch } : section)),
    }));

  // --- Publicar -------------------------------------------------------------
  const firstTime = event.status === "draft";
  const pendingPublication = firstTime || dirty || data.publication.hasUnpublishedChanges;
  const incomplete = ordered.find((section) => errors[section.id]);
  const blocker = ((): PublishBlocker | null => {
    if (incomplete) {
      const name = sectionLabel(incomplete.type, event.type);
      return {
        title: "Falta completar un dato",
        description: `En “${name}” quedó algo a medias. Complétalo o quítalo para publicar.`,
        actionLabel: `Ir a ${name}`,
        onAction: () => openSection(incomplete.type),
      };
    }
    if (data.locations.length === 0) {
      return {
        title: "Falta el lugar",
        description: "Tus invitados necesitan saber dónde es. Agrega al menos un lugar para publicar.",
        actionLabel: "Agregar lugar",
        onAction: () => openSection("location"),
      };
    }
    if (!event.rsvpDeadline && draft.sections.some((section) => section.type === "rsvp" && section.isVisible)) {
      return {
        title: "Falta la fecha límite",
        description: "Indica hasta cuándo pueden confirmar tus invitados.",
        actionLabel: "Elegir fecha límite",
        onAction: () => go({ mode: "settings", setting: "confirmaciones" }),
      };
    }
    return null;
  })();

  async function publish() {
    if (!(await flush())) {
      setNotice({ tone: "danger", text: "No publicamos porque hay cambios sin guardar. Intenta de nuevo." });
      return;
    }
    const result = await actions
      .publish(event.id)
      .catch((): ActionResult<{ publishedAt: string }> => ({ ok: false, error: { code: "INTERNAL", message: "No pudimos publicar. Revisa tu conexión a internet." } }));
    setNotice(result.ok ? { tone: "success", text: result.message ?? "Publicado." } : { tone: "danger", text: result.error.message });
    if (result.ok) router.refresh();
  }

  const status = problem && dirty
    ? "Sin guardar"
    : incomplete && !saving
      ? "Falta completar un dato"
      : dirty || saving
        ? "Guardando…"
        : firstTime
          ? "Borrador guardado"
          : data.publication.hasUnpublishedChanges
            ? "Guardado. Falta publicar"
            : "Publicada y al día";
  const settled = !dirty && !saving;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex min-h-16 items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:gap-4 sm:px-5">
        <Link href={eventHref} aria-label="Volver al evento" className="flex min-h-11 min-w-9 shrink-0 items-center gap-1.5 font-semibold text-primary">
          <EditorIcon path={GLYPH.back} />
          <span className="hidden sm:inline">Volver</span>
        </Link>
        <h1 className="min-w-0 truncate font-display text-title font-medium text-ink">{event.name}</h1>
        <p role="status" className="flex shrink-0 items-center gap-1.5 text-body-sm text-ink-muted">
          {settled ? <EditorIcon path={GLYPH.check} size={18} className="text-success" /> : null}
          <span className={cn(settled && "max-md:sr-only", (problem || incomplete) && "max-sm:sr-only")}>{status}</span>
        </p>
        <span className="flex-1" />
        <Button variant="secondary" className="max-md:px-3" disabled={!canUndo} aria-label="Deshacer" title="Deshacer el último cambio de texto, orden o diseño" onClick={undo}>
          <EditorIcon path={GLYPH.undo} size={20} />
          <span className="hidden md:inline">Deshacer</span>
        </Button>
        <PublishButton firstTime={firstTime} disabled={!pendingPublication || problem?.kind === "conflict"} blocker={blocker} onPublish={publish} />
      </header>

      {problem && dirty ? (
        <InlineAlert
          tone="danger"
          className="rounded-none border-x-0 border-t-0 px-5"
          title={problem.kind === "conflict" ? "Alguien más cambió esta invitación" : "Tus últimos cambios no se guardaron"}
          action={
            <Button size="sm" variant="secondary" onClick={() => (problem.kind === "conflict" ? reload() : void flush())}>
              {problem.kind === "conflict" ? "Cargar la última versión" : "Reintentar"}
            </Button>
          }
        >
          {problem.kind === "conflict" ? "Para no borrar su trabajo dejamos de guardar el tuyo. Al cargar la última versión perderás lo que no se guardó." : problem.message}
        </InlineAlert>
      ) : null}
      {notice ? <InlineAlert tone={notice.tone} title={notice.text} className="rounded-none border-x-0 border-t-0 px-5 py-3" /> : null}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[6.5rem_minmax(22rem,27.5rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <nav aria-label="Qué quieres cambiar" className="row-start-2 flex gap-1 border-t border-line bg-surface px-2 py-1.5 lg:row-start-1 lg:flex-col lg:gap-2 lg:border-t-0 lg:border-r lg:px-2.5 lg:py-4">
          {MODES.map((item) => (
            <ModeButton key={item.mode} label={item.label} icon={item.icon} active={view.mode === item.mode && !seeing} onClick={() => go(item.view)} />
          ))}
          <ModeButton label="Ver" icon={GLYPH.eye} active={seeing} onClick={() => setSeeing(true)} className="lg:hidden" />
        </nav>

        <main
          ref={panelRef}
          id="contenido"
          tabIndex={-1}
          className={cn("row-start-1 overflow-y-auto border-line px-4 pt-5 pb-10 focus:shadow-none focus:outline-none sm:px-6 lg:border-r", seeing && "max-lg:hidden")}
        >
          <div className="mx-auto max-w-xl">
            {view.mode === "design" ? (
              <DesignPanel
                templates={templatesFor(event.type)}
                template={template}
                theme={draft.theme}
                sampleName={sampleName(draft, event.type)}
                fontClassName={fontClassName}
                onTemplate={(templateId) =>
                  change("template", (current) => ({
                    ...current,
                    templateId,
                    // Colores y letra son propios de cada estilo.
                    theme: { ...current.theme, paletteId: undefined, accent: undefined, fontPairingId: undefined },
                  }))
                }
                onChange={(key, theme) => change(key, (current) => ({ ...current, theme }))}
              />
            ) : view.mode === "settings" ? (
              <SettingsPanel
                key={view.setting}
                setting={view.setting}
                event={event}
                version={version}
                labels={labels}
                settings={settings}
                onOpen={(setting) => go({ mode: "settings", setting })}
                onBack={() => go({ mode: "settings", setting: null })}
              />
            ) : selected ? (
              <SectionEditor
                key={selected.id}
                section={selected}
                error={errors[selected.id]}
                next={ordered.find((section) => section.isVisible && section.sortOrder > selected.sortOrder)}
                data={data}
                template={template}
                actions={actions}
                labels={labels}
                onVersion={acceptVersion}
                onChange={(config) => updateSection(selected.id, { config })}
                onVisible={(isVisible) => {
                  updateSection(selected.id, { isVisible });
                  if (!isVisible) {
                    go({ mode: "content", section: null });
                    setNotice({ tone: "success", text: "La quitamos de la invitación. Tus textos se conservan." });
                  }
                }}
                go={go}
              />
            ) : (
              <ContentPanel
                eventType={event.type}
                sections={draft.sections}
                summaries={summaries}
                errors={errors}
                onOpen={openSection}
                onMove={(id, direction) => change(`move:${id}:${direction}:${Date.now()}`, (current) => ({ ...current, sections: moveSection(current.sections, id, direction) }))}
                onAdd={(section) => {
                  updateSection(section.id, { isVisible: true });
                  openSection(section.type);
                }}
              />
            )}
          </div>
        </main>

        <aside aria-label="Vista previa" className={cn("row-start-1 min-h-0 bg-surface-sunken lg:col-start-3", !seeing && "max-lg:hidden")}>
          <PreviewFrame src={previewSrc} payload={previewPayload} focus={openType} onSelect={openSection} />
        </aside>
      </div>
    </div>
  );
}

function sampleName(draft: Draft, type: "wedding" | "xv"): string {
  const title = draft.sections.find((section) => section.type === "hero")?.config.title;
  return typeof title === "string" && title.trim() ? title.trim() : type === "wedding" ? "Ana & Diego" : "Valentina";
}

function ModeButton({ label, icon, active, onClick, className }: { label: string; icon: string; active: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onClick}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-body-sm font-semibold lg:min-h-20 lg:flex-none lg:gap-1.5",
        active ? "bg-primary-soft text-primary" : "text-ink-muted hover:bg-paper",
        className,
      )}
    >
      <EditorIcon path={icon} />
      {label}
    </button>
  );
}

/** Los mensajes propios se muestran; los técnicos del esquema, no. */
function friendlyReason(reason: string): string {
  const message = reason.slice(reason.indexOf(": ") + 2);
  return /^(Pega|Escribe) /.test(message) ? message : "Complétalo o quítalo. Mientras tanto, conservamos lo último que se guardó de esta parte.";
}

/** Formulario de una parte: campos, fotos o listas, y el paso a la siguiente. */
function SectionEditor({
  section,
  error,
  next,
  data,
  template,
  actions,
  labels,
  onVersion,
  onChange,
  onVisible,
  go,
}: {
  section: DraftSection;
  error: string | undefined;
  next: DraftSection | undefined;
  data: EditorData;
  template: TemplateManifest;
  actions: EditorActions;
  labels: { date: string; deadline: string | null };
  onVersion: (version: number) => void;
  onChange: (config: Record<string, unknown>) => void;
  onVisible: (visible: boolean) => void;
  go: (view: EditorView) => void;
}) {
  const { type } = section;
  const setting = type === "countdown" || type === "event_details" ? "fecha" : type === "rsvp" ? "confirmaciones" : null;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackButton onClick={() => go({ mode: "content", section: null })}>Todas las partes</BackButton>
        <PanelHeading title={sectionLabel(type, data.access.event.type)} description={SECTION_HELP[type]} />
      </div>

      {error ? (
        <InlineAlert tone="warning" title="Falta completar un dato">
          {friendlyReason(error)}
        </InlineAlert>
      ) : null}

      {setting ? (
        <button type="button" onClick={() => go({ mode: "settings", setting })} className="flex w-full items-center gap-3.5 rounded-lg bg-surface-sunken p-3.5 text-left hover:bg-primary-soft">
          <EditorIcon path={SETTING_GLYPH[setting]} className="text-primary" />
          <span className="flex-1">
            <span className="block font-semibold text-ink first-letter:uppercase">
              {setting === "fecha" ? labels.date : labels.deadline ? `Hasta el ${labels.deadline}` : "Define la fecha límite"}
            </span>
            <span className="block text-body-sm text-ink-muted">Cambiar en Ajustes</span>
          </span>
          <EditorIcon path={GLYPH.next} size={18} className="text-ink-muted" />
        </button>
      ) : null}

      <SectionInspector
        type={type}
        config={section.config}
        eventType={data.access.event.type}
        onChange={onChange}
        extra={<SectionExtra sectionId={section.id} type={type} template={template} data={data} actions={actions} onVersion={onVersion} />}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        {isFixedSection(type) ? (
          <span />
        ) : section.isVisible ? (
          <button type="button" onClick={() => onVisible(false)} className="min-h-11 font-semibold text-primary underline decoration-line-strong underline-offset-4">
            Quitar de la invitación
          </button>
        ) : (
          <Button onClick={() => onVisible(true)}>Agregar a la invitación</Button>
        )}
        {next ? (
          <Button variant="secondary" onClick={() => go({ mode: "content", section: next.type })}>
            Sigue: {sectionLabel(next.type, data.access.event.type)}
            <EditorIcon path={GLYPH.next} size={18} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Contenido que vive en tablas propias (se guarda al instante en el borrador). */
function SectionExtra({
  sectionId,
  type,
  template,
  data,
  actions,
  onVersion,
}: {
  sectionId: string;
  type: SectionType;
  template: TemplateManifest;
  data: EditorData;
  actions: EditorActions;
  onVersion: (version: number) => void;
}) {
  const common = {
    organizationId: data.access.organization.id,
    eventId: data.access.event.id,
    media: data.media,
    mediaBaseUrl: data.mediaBaseUrl,
    quotaBytes: data.storageQuotaBytes,
    actions: actions.media,
  };
  const library: PhotoLibrary = { ...common, register: actions.media.register };
  switch (type) {
    case "hero":
      return <MediaPanel mode="cover" coverMediaId={data.coverMediaId} onVersion={onVersion} {...common} />;
    case "gallery":
      return <MediaPanel mode="gallery" coverMediaId={data.coverMediaId} onVersion={onVersion} {...common} />;
    case "schedule":
      return <ScheduleEditor data={data} saveAction={actions.schedule.save} deleteAction={actions.schedule.remove} />;
    case "location":
      return (
        <LocationsManager
          eventId={data.access.event.id}
          locations={data.locations}
          photoField={(mediaId, onBusy) => <PhotoField label="Foto del lugar" initial={mediaId} library={library} onBusy={onBusy} />}
          canEdit
          createAction={actions.locations.create}
          updateAction={actions.locations.update}
          deleteAction={actions.locations.remove}
        />
      );
    case "important_people":
      return <PeopleEditor data={data} library={library} saveAction={actions.people.save} deleteAction={actions.people.remove} reorder={actions.people.reorder} />;
    case "lodging":
      return <LodgingEditor data={data} saveAction={actions.lodgings.save} deleteAction={actions.lodgings.remove} />;
    case "gift_registry":
      return (
        <GiftEditors
          data={data}
          saveRegistry={actions.gifts.saveRegistry}
          deleteRegistry={actions.gifts.removeRegistry}
          saveAccount={actions.gifts.saveAccount}
          deleteAccount={actions.gifts.removeAccount}
        />
      );
    default: {
      const limits = sectionMediaLimits(template, type);
      const mediaIds = data.sections.find((section) => section.id === sectionId)?.mediaIds ?? {};
      return (
        <>
          {MEDIA_SLOTS.map((slot) => {
            const max = limits[slot];
            return max ? (
              <SectionMediaPanel
                key={slot}
                sectionId={sectionId}
                slot={slot}
                max={max}
                mediaIds={mediaIds[slot] ?? []}
                emptyHint={type === "intro" || type === "quote" || type === "footer" ? "Sin foto mostramos una ilustración del diseño." : "Es opcional."}
                {...common}
              />
            ) : null;
          })}
        </>
      );
    }
  }
}
