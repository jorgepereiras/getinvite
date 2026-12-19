"use client";

import { type ReactNode } from "react";
import { type SectionType } from "@/templates/schema/sections";
import { EditorField, Repeater, TextAreaField, TextField } from "./fields";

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
    <TextField label="Título de la sección" value={str(config.title)} onChange={(v) => set("title", v)} max={80} placeholder={placeholder} hint="Déjalo vacío para usar el título sugerido." />
  );

  switch (type) {
    case "hero":
      return (
        <div className="flex flex-col gap-4">
          <TextField label="Nombres" value={str(config.title)} onChange={(v) => set("title", v)} max={80} placeholder={eventType === "wedding" ? "Ana & Diego" : "Valentina"} />
          <TextField label="Texto superior" value={str(config.eyebrow)} onChange={(v) => set("eyebrow", v)} max={40} placeholder={eventType === "wedding" ? "Nuestra boda" : "Mis XV años"} />
          <TextField label="Subtítulo" value={str(config.subtitle)} onChange={(v) => set("subtitle", v)} max={120} />
          <TextAreaField label="Frase" value={str(config.phrase)} onChange={(v) => set("phrase", v)} max={200} rows={2} />
          {extra}
        </div>
      );
    case "intro":
      return (
        <div className="flex flex-col gap-4">
          <TextField label="Título (opcional)" value={str(config.title)} onChange={(v) => set("title", v)} max={80} />
          <TextAreaField label="Mensaje de bienvenida" value={str(config.text)} onChange={(v) => set("text", v)} max={1000} rows={5} />
          {extra}
        </div>
      );
    case "couple_or_host":
      return (
        <div className="flex flex-col gap-4">
          {title(eventType === "wedding" ? "Con la bendición de" : "Me acompañan")}
          <EditorField label="Personas">
            {() => (
              <Repeater<{ role?: string; names: string }>
                items={arr(config.items)}
                max={12}
                addLabel="Agregar grupo de personas"
                onChange={(items) => set("items", items)}
                createItem={() => ({ role: "", names: "" })}
                renderItem={(item, update) => (
                  <>
                    <TextField label="Rol" value={item.role} onChange={(v) => update({ ...item, role: v })} max={60} placeholder={eventType === "wedding" ? "Padres de la novia" : "Mis padrinos"} />
                    <TextAreaField label="Nombres (uno por línea)" value={item.names} onChange={(v) => update({ ...item, names: v })} max={160} rows={2} />
                  </>
                )}
              />
            )}
          </EditorField>
          {extra}
        </div>
      );
    case "story":
      return (
        <div className="flex flex-col gap-4">
          {title(eventType === "wedding" ? "Nuestra historia" : "Sobre mí")}
          <TextAreaField label="Texto" value={str(config.text)} onChange={(v) => set("text", v)} max={2000} rows={6} />
          <EditorField label="Momentos (línea de tiempo)">
            {() => (
              <Repeater<{ date?: string; text: string }>
                items={arr(config.milestones)}
                max={10}
                addLabel="Agregar momento"
                onChange={(items) => set("milestones", items)}
                createItem={() => ({ date: "", text: "" })}
                renderItem={(item, update) => (
                  <>
                    <TextField label="Fecha o año" value={item.date} onChange={(v) => update({ ...item, date: v })} max={40} />
                    <TextAreaField label="Descripción" value={item.text} onChange={(v) => update({ ...item, text: v })} max={300} rows={2} />
                  </>
                )}
              />
            )}
          </EditorField>
          {extra}
        </div>
      );
    case "countdown":
      return (
        <div className="flex flex-col gap-4">
          {title("Cuenta regresiva")}
          <TextField label="Mensaje el día del evento" value={str(config.zeroMessage)} onChange={(v) => set("zeroMessage", v)} max={120} placeholder="¡Hoy es el gran día!" />
          <TextField label="Mensaje después del evento" value={str(config.afterMessage)} onChange={(v) => set("afterMessage", v)} max={160} placeholder="Gracias por acompañarnos" />
        </div>
      );
    case "event_details":
      return (
        <div className="flex flex-col gap-4">
          {title("¿Cuándo?")}
          <p className="text-body-sm text-ink-muted">La fecha, la hora y la zona horaria se cambian en Ajustes del evento.</p>
          <TextAreaField label="Nota" value={str(config.note)} onChange={(v) => set("note", v)} max={300} rows={2} />
        </div>
      );
    case "schedule":
    case "location":
      return (
        <div className="flex flex-col gap-4">
          {title(type === "schedule" ? "Programa" : "¿Dónde?")}
          <TextAreaField label="Introducción (opcional)" value={str(config.intro)} onChange={(v) => set("intro", v)} max={300} rows={2} />
          {extra}
        </div>
      );
    case "dress_code":
      return (
        <div className="flex flex-col gap-4">
          {title("Código de vestimenta")}
          <EditorField label="Código">
            {(id) => (
              <select id={id} value={str(config.code) ?? ""} onChange={(e) => set("code", e.target.value || undefined)} className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink">
                <option value="">Sin código</option>
                <option value="formal">Formal</option>
                <option value="black_tie">Etiqueta rigurosa</option>
                <option value="cocktail">Cóctel</option>
                <option value="smart_casual">Casual elegante</option>
                <option value="other">Otro</option>
              </select>
            )}
          </EditorField>
          <TextAreaField label="Descripción" value={str(config.description)} onChange={(v) => set("description", v)} max={300} rows={2} />
          <ColorRepeater label="Colores sugeridos" items={arr(config.suggestedColors)} onChange={(items) => set("suggestedColors", items)} />
          <ColorRepeater label="Colores reservados (evitar)" items={arr(config.avoidColors)} onChange={(items) => set("avoidColors", items)} />
          {extra}
        </div>
      );
    case "gallery":
      return (
        <div className="flex flex-col gap-4">
          {title("Galería")}
          {extra}
        </div>
      );
    case "gift_registry":
      return (
        <div className="flex flex-col gap-4">
          {title("Mesa de regalos")}
          <TextAreaField label="Introducción" value={str(config.intro)} onChange={(v) => set("intro", v)} max={400} rows={3} />
          <TextAreaField label="Texto de lluvia de sobres" value={str(config.envelopeText)} onChange={(v) => set("envelopeText", v)} max={300} rows={2} />
          {extra}
        </div>
      );
    case "rsvp":
      return (
        <div className="flex flex-col gap-4">
          {title("Confirma tu asistencia")}
          <TextAreaField label="Introducción" value={str(config.intro)} onChange={(v) => set("intro", v)} max={400} rows={3} />
          <p className="text-body-sm text-ink-muted">La fecha límite se define en Ajustes → Confirmaciones.</p>
        </div>
      );
    case "footer":
      return (
        <div className="flex flex-col gap-4">
          <TextAreaField label="Mensaje de cierre" value={str(config.closingMessage)} onChange={(v) => set("closingMessage", v)} max={200} rows={2} />
          <TextField label="Firma" value={str(config.signature)} onChange={(v) => set("signature", v)} max={80} hint="Vacío: se usan los nombres de la portada." />
          {extra}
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
