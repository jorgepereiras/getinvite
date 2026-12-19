"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { closeParentDialog, ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LocationsManager } from "@/features/events/components/locations-manager";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import { cn } from "@/lib/utils/cn";
import { getTemplate, sectionMediaLimits, type TemplateManifest } from "@/templates/registry";
import { MEDIA_SLOTS } from "@/templates/schema/media";
import { parseSectionConfig, SECTION_LABELS, type SectionType } from "@/templates/schema/sections";
import { type ThemeConfig, themeConfigSchema } from "@/templates/schema/theme";
import type { EditorData } from "../data";
import { DesignPanel } from "./design-panel";
import { SmallButton, Toggle } from "./fields";
import { GiftEditors, ScheduleEditor } from "./list-editors";
import { type MediaActions, MediaPanel } from "./media-panel";
import { PreviewFrame } from "./preview-frame";
import { type Config, SectionInspector } from "./section-inspector";
import { SectionMediaPanel } from "./section-media-panel";
import { useUnsavedGuard } from "./use-unsaved-guard";

type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export type EditorActions = {
  save: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  publish: (eventId: string) => Promise<ActionResult<{ publishedAt: string }>>;
  media: MediaActions;
  schedule: { save: FormAction; remove: FormAction };
  gifts: { saveRegistry: FormAction; removeRegistry: FormAction; saveAccount: FormAction; removeAccount: FormAction };
  locations: { create: FormAction; update: FormAction; remove: FormAction };
};

type DraftSection = { id: string; type: SectionType; isVisible: boolean; sortOrder: number; config: Config };

function serialize(sections: DraftSection[], theme: ThemeConfig) {
  return JSON.stringify({ sections, theme });
}

/**
 * P-09 Editor de invitación (ADR-029). Configuración estructurada + componentes
 * predefinidos del motor: no es un lienzo libre. Guarda en BORRADOR; los invitados
 * solo ven los cambios al publicar.
 */
export function InvitationEditor({
  data,
  actions,
  previewSrc,
}: {
  data: EditorData;
  actions: EditorActions;
  previewSrc: string;
}) {
  const router = useRouter();
  const template = getTemplate(data.access.event.templateId);
  const eventId = data.access.event.id;

  const initialSections = useMemo<DraftSection[]>(
    () =>
      data.sections.map((section) => ({
        id: section.id,
        type: section.type,
        isVisible: section.isVisible,
        sortOrder: section.sortOrder,
        config: (section.config && typeof section.config === "object" ? section.config : {}) as Config,
      })),
    // Solo al montar: las ediciones locales no se pisan con datos del servidor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialTheme = useMemo(() => {
    const parsed = themeConfigSchema.safeParse(data.theme ?? {});
    return parsed.success ? parsed.data : themeConfigSchema.parse({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [sections, setSections] = useState(initialSections);
  const [theme, setTheme] = useState<ThemeConfig>(initialTheme);
  const [baseline, setBaseline] = useState(() => serialize(initialSections, initialTheme));
  const [version, setVersion] = useState(data.version);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"sections" | "design">("sections");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [status, setStatus] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saving, startSaving] = useTransition();
  const [publishing, startPublishing] = useTransition();

  const ordered = useMemo(() => [...sections].sort((a, b) => a.sortOrder - b.sortOrder), [sections]);
  const dirty = serialize(sections, theme) !== baseline;
  useUnsavedGuard(dirty);

  // Validación en vivo con los mismos esquemas que el servidor y el renderizador.
  const sectionErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    for (const section of sections) {
      const result = parseSectionConfig(section.type, 1, section.config);
      if (!result.ok) errors[section.id] = result.reason;
    }
    return errors;
  }, [sections]);
  const hasErrors = Object.keys(sectionErrors).length > 0;

  // Las fotos se guardan al momento (fuera del borrador local): salen de los datos del servidor.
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
      event: { ...(base.event ?? {}), theme },
      sections: sections.map((section) => ({ ...section, schemaVersion: 1, media: sectionMedia.get(section.id) })),
    };
  }, [data.previewPayload, sections, sectionMedia, theme]);

  const updateSection = (id: string, patch: Partial<DraftSection>) =>
    setSections((current) => current.map((section) => (section.id === id ? { ...section, ...patch } : section)));

  const move = (id: string, direction: -1 | 1) => {
    const middle = ordered.filter((s) => s.type !== "hero" && s.type !== "footer");
    const index = middle.findIndex((s) => s.id === id);
    const target = middle[index + direction];
    const source = middle[index];
    if (!source || !target) return;
    setSections((current) =>
      current.map((section) =>
        section.id === source.id
          ? { ...section, sortOrder: target.sortOrder }
          : section.id === target.id
            ? { ...section, sortOrder: source.sortOrder }
            : section,
      ),
    );
  };

  function save() {
    if (hasErrors) {
      setStatus({ tone: "danger", text: "Corrige las secciones marcadas antes de guardar." });
      return;
    }
    startSaving(async () => {
      const result = await actions.save({
        eventId,
        version,
        theme,
        sections: sections.map(({ id, type, isVisible, sortOrder, config }) => ({ id, type, isVisible, sortOrder, config })),
      });
      if (result.ok) {
        setVersion(result.data.version);
        setBaseline(serialize(sections, theme));
        setServerErrors({});
        setStatus({ tone: "success", text: result.message ?? "Guardado." });
        router.refresh();
      } else {
        setServerErrors(
          Object.fromEntries(Object.entries(result.error.fieldErrors ?? {}).map(([key, value]) => [key, value?.[0] ?? ""])),
        );
        setStatus({ tone: "danger", text: result.error.message });
      }
    });
  }

  function publish() {
    startPublishing(async () => {
      const result = await actions.publish(eventId);
      setStatus(result.ok ? { tone: "success", text: result.message ?? "Publicado." } : { tone: "danger", text: result.error.message });
      if (result.ok) router.refresh();
    });
  }

  function discard() {
    const saved = JSON.parse(baseline) as { sections: DraftSection[]; theme: ThemeConfig };
    setSections(saved.sections);
    setTheme(saved.theme);
    setServerErrors({});
    setStatus({ tone: "info", text: "Se descartaron los cambios sin guardar." });
  }

  if (!template) {
    return (
      <InlineAlert tone="info" title="Primero elige un diseño para tu invitación." action={<a className="font-semibold text-primary underline" href="template">Elegir diseño</a>} />
    );
  }

  const selected = sections.find((section) => section.id === selectedId) ?? null;
  const isPublished = data.access.event.status === "published" || data.access.event.status === "paused";

  return (
    <div className="flex flex-col gap-4">
      {/* Barra de estado y acciones */}
      <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 shadow-sm lg:top-2">
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          {dirty ? (
            <Badge tone="warning" icon={<span aria-hidden="true">●</span>}>Cambios sin guardar</Badge>
          ) : (
            <Badge tone="success" icon={<span aria-hidden="true">✓</span>}>Borrador guardado</Badge>
          )}
          {isPublished && data.publication.hasUnpublishedChanges && !dirty ? (
            <Badge tone="info">Hay cambios sin publicar</Badge>
          ) : null}
          {isPublished && !data.publication.hasUnpublishedChanges && !dirty ? <Badge tone="neutral">Publicado al día</Badge> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty ? (
            <ConfirmDialog triggerLabel="Descartar" triggerVariant="ghost" title="¿Descartar los cambios?" description="Se perderán los cambios que no has guardado.">
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={closeParentDialog}>Seguir editando</Button>
                <Button variant="danger" onClick={(event) => { discard(); closeParentDialog(event); }}>Descartar cambios</Button>
              </div>
            </ConfirmDialog>
          ) : null}
          <Button onClick={save} loading={saving} disabled={!dirty || publishing}>
            Guardar
          </Button>
          <Button
            variant={isPublished ? "secondary" : "celebrate"}
            onClick={publish}
            loading={publishing}
            disabled={dirty || saving || (isPublished && !data.publication.hasUnpublishedChanges)}
            title={dirty ? "Guarda antes de publicar" : undefined}
          >
            {isPublished ? "Publicar cambios" : "Publicar"}
          </Button>
        </div>
      </div>
      {status ? <InlineAlert tone={status.tone} title={status.text} /> : null}
      {dirty ? <p className="text-caption text-ink-muted">Guarda antes de publicar. Tus invitados solo ven la versión publicada.</p> : null}

      {/* Móvil: alternar editar/vista previa */}
      <div role="group" aria-label="Vista" className="flex gap-1 self-start rounded-full bg-surface-sunken p-1 lg:hidden">
        {(["edit", "preview"] as const).map((view) => (
          <button key={view} type="button" aria-pressed={mobileView === view} onClick={() => setMobileView(view)} className={cn("min-h-9 rounded-full px-4 text-body-sm font-semibold", mobileView === view ? "bg-surface text-primary shadow-sm" : "text-ink-muted")}>
            {view === "edit" ? "Editar" : "Vista previa"}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className={cn("flex flex-col gap-4", mobileView === "preview" && "hidden lg:flex")}>
          <div role="tablist" aria-label="Editor" className="flex gap-4 border-b border-line">
            {(["sections", "design"] as const).map((option) => (
              <button
                key={option}
                role="tab"
                type="button"
                aria-selected={tab === option}
                onClick={() => setTab(option)}
                className={cn("min-h-11 border-b-2 px-1 font-semibold", tab === option ? "border-primary text-primary" : "border-transparent text-ink-muted")}
              >
                {option === "sections" ? "Secciones" : "Diseño"}
              </button>
            ))}
          </div>

          {tab === "design" ? (
            <DesignPanel template={template} theme={theme} onChange={setTheme} />
          ) : selected ? (
            <div className="flex flex-col gap-4">
              <button type="button" onClick={() => setSelectedId(null)} className="self-start text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
                ← Todas las secciones
              </button>
              <h2 className="text-title font-semibold text-ink">{SECTION_LABELS[selected.type]}</h2>
              {sectionErrors[selected.id] || serverErrors[selected.id] ? (
                <InlineAlert tone="danger" title="Revisa esta sección">
                  {serverErrors[selected.id] ?? sectionErrors[selected.id]}
                </InlineAlert>
              ) : null}
              {selected.type !== "hero" && selected.type !== "footer" ? (
                <Toggle label="Mostrar en la invitación" checked={selected.isVisible} onChange={(isVisible) => updateSection(selected.id, { isVisible })} />
              ) : null}
              <SectionInspector
                type={selected.type}
                config={selected.config}
                eventType={data.access.event.type}
                onChange={(config) => updateSection(selected.id, { config })}
                extra={<SectionExtra key={selected.id} sectionId={selected.id} type={selected.type} template={template} data={data} actions={actions} onVersion={setVersion} />}
              />
            </div>
          ) : (
            <ol className="flex flex-col gap-2" aria-label="Secciones de la invitación">
              {ordered.map((section) => {
                const fixed = section.type === "hero" || section.type === "footer";
                const middle = ordered.filter((s) => s.type !== "hero" && s.type !== "footer");
                const index = middle.findIndex((s) => s.id === section.id);
                const error = sectionErrors[section.id] || serverErrors[section.id];
                return (
                  <li key={section.id} className={cn("flex items-center gap-2 rounded-md border bg-surface p-2", error ? "border-danger" : "border-line")}>
                    <button type="button" onClick={() => setSelectedId(section.id)} className="flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-sm px-2 text-left hover:bg-paper">
                      <span className={cn("font-semibold", section.isVisible ? "text-ink" : "text-ink-subtle")}>{SECTION_LABELS[section.type]}</span>
                      <span className={cn("text-caption", error ? "text-danger" : "text-ink-muted")}>
                        {error ? "Revisa esta sección" : fixed ? (section.type === "hero" ? "Siempre primera" : "Siempre al final") : section.isVisible ? "Visible" : "Oculta"}
                      </span>
                    </button>
                    {!fixed ? (
                      <>
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={`Mostrar ${SECTION_LABELS[section.type]}`}
                          checked={section.isVisible}
                          onChange={(event) => updateSection(section.id, { isVisible: event.target.checked })}
                          className="size-5 accent-primary"
                        />
                        <SmallButton disabled={index === 0} onClick={() => move(section.id, -1)} label={`Subir ${SECTION_LABELS[section.type]}`}>↑</SmallButton>
                        <SmallButton disabled={index === middle.length - 1} onClick={() => move(section.id, 1)} label={`Bajar ${SECTION_LABELS[section.type]}`}>↓</SmallButton>
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className={cn("lg:sticky lg:top-24 lg:h-[calc(100svh-8rem)]", mobileView === "edit" && "hidden lg:block")}>
          <PreviewFrame src={previewSrc} payload={previewPayload} />
        </div>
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
  const note = <p className="text-caption text-ink-muted">Estos elementos se guardan al momento en el borrador.</p>;
  const common = {
    organizationId: data.access.organization.id,
    eventId: data.access.event.id,
    media: data.media,
    coverMediaId: data.coverMediaId,
    mediaBaseUrl: data.mediaBaseUrl,
    quotaBytes: data.storageQuotaBytes,
    actions: actions.media,
    onVersion,
  };
  switch (type) {
    case "hero":
      return <MediaPanel mode="cover" {...common} />;
    case "gallery":
      return <MediaPanel mode="gallery" {...common} />;
    case "schedule":
      return (
        <div className="flex flex-col gap-2">
          {note}
          <ScheduleEditor data={data} saveAction={actions.schedule.save} deleteAction={actions.schedule.remove} />
        </div>
      );
    case "location":
      return (
        <div className="flex flex-col gap-2">
          {note}
          <LocationsManager
            eventId={data.access.event.id}
            locations={data.locations}
            canEdit
            createAction={actions.locations.create}
            updateAction={actions.locations.update}
            deleteAction={actions.locations.remove}
          />
        </div>
      );
    case "gift_registry":
      return (
        <div className="flex flex-col gap-2">
          {note}
          <GiftEditors
            data={data}
            saveRegistry={actions.gifts.saveRegistry}
            deleteRegistry={actions.gifts.removeRegistry}
            saveAccount={actions.gifts.saveAccount}
            deleteAccount={actions.gifts.removeAccount}
          />
        </div>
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
                organizationId={common.organizationId}
                eventId={common.eventId}
                sectionId={sectionId}
                slot={slot}
                max={max}
                mediaIds={mediaIds[slot] ?? []}
                media={data.media}
                mediaBaseUrl={data.mediaBaseUrl}
                quotaBytes={data.storageQuotaBytes}
                emptyHint={type === "intro" || type === "footer" ? "Sin foto se muestra la ilustración del diseño." : "Es opcional."}
                actions={actions.media}
              />
            ) : null;
          })}
        </>
      );
    }
  }
}
