"use client";

import { type ReactNode } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { EventGeneralForm, RsvpDeadlineForm } from "@/features/events/components/event-forms";
import { PublicationActions } from "@/features/events/components/status-actions";
import { CopyLinkButton } from "@/features/guests/components/copy-link-button";
import { TemplateEditor } from "@/features/sharing/components/template-editor";
import { type TemplateValues } from "@/features/sharing/domain/whatsapp";
import { type FormState } from "@/lib/errors/action-result";
import type { EditorData } from "../data";
import { type SettingId } from "../domain/view";
import { EditorIcon, GLYPH, SETTING_GLYPH } from "./editor-icons";
import { BackButton, PanelHeading } from "./fields";

type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export type SettingsProps = {
  siteHost: string;
  publicUrl: string;
  allTimezones: string[];
  timezoneLabel: string;
  whatsapp: { initial: string; isDefault: boolean; sample: TemplateValues };
  actions: { general: FormAction; rsvp: FormAction; whatsapp: FormAction; status: FormAction };
};

const SETTINGS: Record<SettingId, { title: string; description: string }> = {
  fecha: { title: "Fecha y hora", description: "La usan la portada, la cuenta regresiva y el calendario." },
  confirmaciones: { title: "Confirmaciones", description: "Hasta cuándo pueden responder y qué les preguntas." },
  compartir: { title: "Enlace y WhatsApp", description: "La dirección de tu invitación y el mensaje para compartirla." },
  visibilidad: { title: "Visibilidad", description: "Decide si tus invitados pueden abrir la invitación." },
};

const STATUS_SUMMARY = {
  draft: "Aún no se publica",
  published: "Tus invitados pueden verla",
  paused: "En pausa",
  archived: "Archivada",
} as const;

/**
 * Ajustes del evento (datos y reglas, nada visual). Son los mismos formularios y
 * acciones de siempre: cada uno se guarda con su botón, porque algunos —como la
 * fecha límite— se aplican de inmediato.
 */
export function SettingsPanel({
  setting,
  event,
  version,
  labels,
  settings,
  onOpen,
  onBack,
}: {
  setting: SettingId | null;
  event: EditorData["access"]["event"];
  version: number;
  labels: { date: string; deadline: string | null };
  settings: SettingsProps;
  onOpen: (setting: SettingId) => void;
  onBack: () => void;
}) {
  if (!setting) {
    const summary: Record<SettingId, string> = {
      fecha: labels.date,
      confirmaciones: labels.deadline ? `Hasta el ${labels.deadline}` : "Define la fecha límite",
      compartir: `…/e/${event.slug}`,
      visibilidad: STATUS_SUMMARY[event.status],
    };
    return (
      <div className="flex flex-col gap-6">
        <PanelHeading title="Ajustes" description="Los datos y las reglas del evento. No cambian el diseño." />
        <ul className="overflow-hidden rounded-lg border border-line bg-surface">
          {(Object.keys(SETTINGS) as SettingId[]).map((id) => (
            <li key={id} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => onOpen(id)} className="flex min-h-16 w-full items-center gap-3.5 rounded-md px-3.5 py-2.5 text-left -outline-offset-2 hover:bg-paper">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-paper text-primary">
                  <EditorIcon path={SETTING_GLYPH[id]} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">{SETTINGS[id].title}</span>
                  <span className={`block truncate text-body-sm ${id === "confirmaciones" && !labels.deadline ? "text-warning" : "text-ink-muted"}`}>{summary[id]}</span>
                </span>
                <EditorIcon path={GLYPH.next} size={18} className="text-ink-muted" />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-body-sm text-ink-muted">Para archivar o eliminar el evento, vuelve a la página del evento y entra a Administrar.</p>
      </div>
    );
  }

  const current = { ...event, version };
  const forms: Record<SettingId, ReactNode> = {
    fecha: (
      <EventGeneralForm part="date" action={settings.actions.general} event={current} slugEditable={!event.publishedAt} siteHost={settings.siteHost} allTimezones={settings.allTimezones} />
    ),
    confirmaciones: <RsvpDeadlineForm action={settings.actions.rsvp} event={{ ...current, timezoneLabel: settings.timezoneLabel }} />,
    compartir: (
      <>
        <div className="flex flex-col items-start gap-3">
          <EventGeneralForm part="link" action={settings.actions.general} event={current} slugEditable={!event.publishedAt} siteHost={settings.siteHost} allTimezones={settings.allTimezones} />
          <CopyLinkButton link={settings.publicUrl} />
        </div>
        <section aria-labelledby="ajuste-whatsapp" className="flex flex-col gap-4 border-t border-line pt-6">
          <div className="flex flex-col gap-1">
            <h3 id="ajuste-whatsapp" className="text-subtitle font-semibold text-ink">
              Mensaje de WhatsApp
            </h3>
            <p className="text-body-sm text-ink-muted">
              Es el texto que aparece al compartir el enlace personal de cada grupo. Tú lo envías; no hay envíos automáticos.
            </p>
          </div>
          <TemplateEditor eventId={event.id} action={settings.actions.whatsapp} {...settings.whatsapp} />
        </section>
      </>
    ),
    visibilidad:
      event.status === "draft" ? (
        <InlineAlert tone="info" title="Tu invitación aún no está publicada">
          Cuando esté lista, usa el botón Publicar de arriba. Después podrás pausarla desde aquí.
        </InlineAlert>
      ) : (
        <>
          <InlineAlert
            tone={event.status === "paused" ? "warning" : "success"}
            title={event.status === "paused" ? "Está en pausa: tus invitados no pueden verla" : "Tus invitados pueden verla"}
          />
          <PublicationActions action={settings.actions.status} eventId={event.id} version={version} status={event.status} />
          <p className="text-body-sm text-ink-muted">Mientras esté en pausa, quien abra el enlace verá un aviso de que no está disponible.</p>
        </>
      ),
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <BackButton onClick={onBack}>Todos los ajustes</BackButton>
        <PanelHeading {...SETTINGS[setting]} />
      </div>
      {forms[setting]}
    </div>
  );
}
