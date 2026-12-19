"use client";

import { type ReactNode } from "react";
import { type SectionType } from "@/templates/schema/sections";
import { TEXT_IDEAS } from "../domain/section-guide";
import { EditorField, MoreOptions, Repeater, TextAreaField, TextField, TextIdeas } from "./fields";

/**
 * Formulario de configuración por tipo de sección. Cada control escribe una
 * clave conocida del esquema (sections.ts); los límites coinciden con el esquema.
 */
export type Config = Record<string, unknown>;

type Props = {
  type: SectionType;
  config: Config;
  onChange: (config: Config) => void;
  eventType: "wedding" | "xv";
  /** Contenido extra (fotos, listas de la base) que se edita fuera del JSON. */
  extra?: ReactNode;
};

const str = (value: unknown) => (typeof value === "string" ? value : undefined);
const arr = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export function SectionInspector({ type, config, onChange, eventType, extra }: Props) {
  const set = (key: string, value: unknown) => onChange({ ...config, [key]: value === "" ? undefined : value });
  const title = (placeholder: string) => (
    <TextField label="Título de la sección" value={str(config.title)} onChange={(v) => set("title", v)} max={80} placeholder={placeholder} hint="Si lo dejas vacío, usamos el título sugerido." />
  );
  const intro = (label: string, max: number) => (
    <TextAreaField label={label} value={str(config.intro)} onChange={(v) => set("intro", v)} max={max} rows={2} />
  );

  switch (type) {
    case "hero":
      return (
        <div className="flex flex-col gap-6">
          <TextField label="Nombres" value={str(config.title)} onChange={(v) => set("title", v)} max={80} placeholder={eventType === "wedding" ? "Ana & Diego" : "Valentina"} />
          {extra}
          <TextAreaField label="Frase" value={str(config.phrase)} onChange={(v) => set("phrase", v)} max={200} rows={2} placeholder="Opcional" />
          <MoreOptions>
            <TextField label="Texto pequeño de arriba" value={str(config.eyebrow)} onChange={(v) => set("eyebrow", v)} max={40} placeholder={eventType === "wedding" ? "Nuestra boda" : "Mis XV años"} />
            <TextField label="Subtítulo" value={str(config.subtitle)} onChange={(v) => set("subtitle", v)} max={120} placeholder="Opcional" />
          </MoreOptions>
        </div>
      );
    case "intro":
      return (
        <div className="flex flex-col gap-6">
          <TextAreaField label="Mensaje" value={str(config.text)} onChange={(v) => set("text", v)} max={1000} rows={4} />
          <TextIdeas ideas={TEXT_IDEAS.intro[eventType]} onPick={(text) => set("text", text)} />
          {extra}
          <MoreOptions>
            <TextField label="Título" value={str(config.title)} onChange={(v) => set("title", v)} max={80} placeholder="Opcional" />
          </MoreOptions>
        </div>
      );
    case "couple_or_host":
      return (
        <div className="flex flex-col gap-6">
          <EditorField label="Personas">
            {() => (
              <Repeater<{ role?: string; names: string }>
                items={arr(config.items)}
                max={12}
                addLabel="Agregar personas"
                onChange={(items) => set("items", items)}
                createItem={() => ({ role: "", names: "" })}
                renderItem={(item, update) => (
                  <>
                    <TextField label="¿Quiénes son?" value={item.role} onChange={(v) => update({ ...item, role: v })} max={60} placeholder={eventType === "wedding" ? "Padres de la novia" : "Mis padrinos"} />
                    <TextAreaField label="Nombres, uno por línea" value={item.names} onChange={(v) => update({ ...item, names: v })} max={160} rows={2} />
                  </>
                )}
              />
            )}
          </EditorField>
          {extra}
          <MoreOptions>{title(eventType === "wedding" ? "Con la bendición de" : "Me acompañan")}</MoreOptions>
        </div>
      );
    case "story":
      return (
        <div className="flex flex-col gap-6">
          <TextAreaField label="Texto" value={str(config.text)} onChange={(v) => set("text", v)} max={2000} rows={6} />
          {extra}
          <EditorField label="Momentos importantes">
            {() => (
              <Repeater<{ date?: string; text: string }>
                items={arr(config.milestones)}
                max={10}
                addLabel="Agregar momento"
                onChange={(items) => set("milestones", items)}
                createItem={() => ({ date: "", text: "" })}
                renderItem={(item, update) => (
                  <>
                    <TextField label="Fecha o año" value={item.date} onChange={(v) => update({ ...item, date: v })} max={40} placeholder="2019" />
                    <TextAreaField label="¿Qué pasó?" value={item.text} onChange={(v) => update({ ...item, text: v })} max={300} rows={2} />
                  </>
                )}
              />
            )}
          </EditorField>
          <MoreOptions>{title(eventType === "wedding" ? "Nuestra historia" : "Sobre mí")}</MoreOptions>
        </div>
      );
    case "countdown":
      return (
        <div className="flex flex-col gap-6">
          <TextField label="Mensaje el día del evento" value={str(config.zeroMessage)} onChange={(v) => set("zeroMessage", v)} max={120} placeholder="¡Hoy es el gran día!" />
          <TextField label="Mensaje después del evento" value={str(config.afterMessage)} onChange={(v) => set("afterMessage", v)} max={160} placeholder="Gracias por acompañarnos" />
          <MoreOptions>{title("Cuenta regresiva")}</MoreOptions>
        </div>
      );
    case "event_details":
      return (
        <div className="flex flex-col gap-6">
          <TextAreaField label="Nota" value={str(config.note)} onChange={(v) => set("note", v)} max={300} rows={2} placeholder="Opcional. Por ejemplo: llega 15 minutos antes." />
          <MoreOptions>{title("¿Cuándo?")}</MoreOptions>
        </div>
      );
    case "schedule":
    case "location":
      return (
        <div className="flex flex-col gap-6">
          {extra}
          <MoreOptions>
            {title(type === "schedule" ? "Programa" : "¿Dónde?")}
            {intro(type === "schedule" ? "Texto antes del programa" : "Texto antes de los lugares", 300)}
          </MoreOptions>
        </div>
      );
    case "dress_code":
      return (
        <div className="flex flex-col gap-6">
          <EditorField label="Tipo de vestimenta">
            {(id) => (
              <select id={id} value={str(config.code) ?? ""} onChange={(e) => set("code", e.target.value || undefined)} className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink">
                <option value="">Sin indicar</option>
                <option value="formal">Formal</option>
                <option value="black_tie">Etiqueta rigurosa</option>
                <option value="cocktail">Cóctel</option>
                <option value="smart_casual">Casual elegante</option>
                <option value="other">Otro</option>
              </select>
            )}
          </EditorField>
          <TextAreaField label="Recomendaciones" value={str(config.description)} onChange={(v) => set("description", v)} max={300} rows={2} />
          <ColorRepeater label="Colores sugeridos" items={arr(config.suggestedColors)} onChange={(items) => set("suggestedColors", items)} />
          <ColorRepeater label="Colores que conviene evitar" items={arr(config.avoidColors)} onChange={(items) => set("avoidColors", items)} />
          {extra}
          <MoreOptions>{title("Código de vestimenta")}</MoreOptions>
        </div>
      );
    case "gallery":
      return (
        <div className="flex flex-col gap-6">
          {extra}
          <MoreOptions>{title("Galería")}</MoreOptions>
        </div>
      );
    case "gift_registry":
      return (
        <div className="flex flex-col gap-6">
          {extra}
          <TextAreaField label="Lluvia de sobres" value={str(config.envelopeText)} onChange={(v) => set("envelopeText", v)} max={300} rows={2} placeholder="Opcional. Por ejemplo: habrá un buzón para sobres en la recepción." />
          <MoreOptions>
            {title("Mesa de regalos")}
            {intro("Texto de introducción", 400)}
          </MoreOptions>
        </div>
      );
    case "rsvp":
      return (
        <div className="flex flex-col gap-6">
          {intro("Mensaje", 400)}
          <MoreOptions>{title("Confirma tu asistencia")}</MoreOptions>
        </div>
      );
    case "important_people":
    case "lodging":
      return (
        <div className="flex flex-col gap-6">
          {extra}
          <MoreOptions>
            {title(type === "lodging" ? "Dónde hospedarte" : "Personas importantes")}
            {intro(type === "lodging" ? "Texto antes de los hoteles" : "Texto antes de las personas", 300)}
          </MoreOptions>
        </div>
      );

    case "quote":
      return (
        <div className="flex flex-col gap-6">
          <TextAreaField label="Frase" value={str(config.text)} onChange={(v) => set("text", v)} max={300} rows={3} />
          <TextField label="¿De quién es?" value={str(config.author)} onChange={(v) => set("author", v)} max={80} placeholder="Opcional" />
          {extra}
        </div>
      );

    case "social":
      return (
        <div className="flex flex-col gap-6">
          <TextField label="Hashtag" value={str(config.hashtag)} onChange={(v) => set("hashtag", v)} max={60} placeholder={eventType === "wedding" ? "#BodaAnaYLuis" : "#MisXVCamila"} hint="Tus invitados podrán copiarlo con un toque." />
          <TextField label="Usuario de Instagram" value={str(config.instagram)} onChange={(v) => set("instagram", v)} max={100} placeholder="@ana.y.luis" hint="Mostramos un botón que abre el perfil." />
          <TextAreaField label="Mensaje" value={str(config.text)} onChange={(v) => set("text", v)} max={300} rows={2} placeholder="Opcional. Por ejemplo: comparte tus fotos del día." />
          <MoreOptions>{title(eventType === "wedding" ? "Comparte con nosotros" : "Comparte conmigo")}</MoreOptions>
        </div>
      );

    case "video":
      return (
        <div className="flex flex-col gap-6">
          <TextField label="Enlace del video" value={str(config.url)} onChange={(v) => set("url", v)} max={500} placeholder="https://youtu.be/…" hint="En YouTube o Vimeo toca Compartir, copia el enlace y pégalo aquí. El video no puede ser privado." />
          <TextAreaField label="Texto" value={str(config.text)} onChange={(v) => set("text", v)} max={300} rows={2} placeholder="Opcional" />
          <MoreOptions>{title(eventType === "wedding" ? "Nuestro video" : "Mi video")}</MoreOptions>
        </div>
      );

    case "footer":
      return (
        <div className="flex flex-col gap-6">
          <TextAreaField label="Mensaje final" value={str(config.closingMessage)} onChange={(v) => set("closingMessage", v)} max={200} rows={2} />
          <TextIdeas ideas={TEXT_IDEAS.footer[eventType]} onPick={(text) => set("closingMessage", text)} />
          {extra}
          <MoreOptions>
            <TextField label="Firma" value={str(config.signature)} onChange={(v) => set("signature", v)} max={80} hint="Si la dejas vacía, usamos los nombres de la portada." />
          </MoreOptions>
        </div>
      );
  }
}

function ColorRepeater({
  label,
  items,
  onChange,
}: {
  label: string;
  items: { name: string; hex: string }[];
  onChange: (items: { name: string; hex: string }[]) => void;
}) {
  return (
    <EditorField label={label}>
      {() => (
        <Repeater<{ name: string; hex: string }>
          items={items}
          max={6}
          addLabel="Agregar color"
          onChange={onChange}
          createItem={() => ({ name: "", hex: "#C6A15B" })}
          renderItem={(item, update) => (
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <TextField label="Nombre del color" value={item.name} onChange={(v) => update({ ...item, name: v })} max={40} />
              </div>
              <label className="flex flex-col gap-1 pb-6 text-body-sm font-semibold text-ink">
                Color
                <input type="color" value={item.hex} onChange={(e) => update({ ...item, hex: e.target.value.toUpperCase() })} className="h-11 w-14 cursor-pointer rounded-md border border-line-strong bg-surface" />
              </label>
            </div>
          )}
        />
      )}
    </EditorField>
  );
}
