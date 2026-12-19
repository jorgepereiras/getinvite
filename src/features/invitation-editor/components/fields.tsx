"use client";

import { type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { EditorIcon, GLYPH } from "./editor-icons";

/**
 * Campos controlados del editor (configuración estructurada: cada campo
 * corresponde a una clave del esquema de la sección; no hay texto libre con formato).
 */

const inputClass =
  "w-full rounded-md border border-line-strong bg-surface px-3 py-2.5 text-body text-ink aria-invalid:border-danger";

export function PanelHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className="flex flex-col gap-1">
      <h2 className="font-display text-display-md font-medium text-balance text-ink">{title}</h2>
      <p className="text-ink-muted">{description}</p>
    </header>
  );
}

export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="-mt-2 mb-1 inline-flex min-h-11 items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">
      <EditorIcon path={GLYPH.back} size={20} />
      {children}
    </button>
  );
}

/** Campos poco usados, plegados para no abrumar. */
export function MoreOptions({ defaultOpen = false, children }: { defaultOpen?: boolean; children: ReactNode }) {
  // `open` inicial sin controlarlo: si cambia después, no se cierra lo que la persona abrió.
  const [initiallyOpen] = useState(defaultOpen);
  return (
    <details open={initiallyOpen} className="group border-t border-line pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-primary [&::-webkit-details-marker]:hidden">
        <EditorIcon path={GLYPH.next} size={18} className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        Más opciones
      </summary>
      <div className="flex flex-col gap-5 pt-2">{children}</div>
    </details>
  );
}

/** Ideas de texto: un toque copia la frase al campo. */
export function TextIdeas({ ideas, onPick }: { ideas: string[]; onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-sm text-ink-muted">¿No sabes qué escribir? Elige una idea y cámbiala a tu gusto.</p>
      <ul className="flex flex-col gap-2">
        {ideas.map((idea) => (
          <li key={idea}>
            <button type="button" onClick={() => onPick(idea)} className="w-full rounded-md border border-line bg-surface px-3.5 py-2.5 text-left text-body-sm text-ink hover:border-primary hover:bg-primary-soft">
              {idea}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EditorField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      {children(id)}
      {hint ? <p className="text-body-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  max,
  hint,
  placeholder,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  max: number;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <EditorField label={label} hint={hint}>
      {(id) => (
        <div className="flex flex-col gap-1">
          <input
            id={id}
            className={inputClass}
            value={value ?? ""}
            maxLength={max}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
          <Counter value={value} max={max} />
        </div>
      )}
    </EditorField>
  );
}

export function TextAreaField({
  label,
  value,
  onChange,
  max,
  rows = 4,
  hint,
  placeholder,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  max: number;
  rows?: number;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <EditorField label={label} hint={hint}>
      {(id) => (
        <div className="flex flex-col gap-1">
          <textarea
            id={id}
            className={cn(inputClass, "resize-y")}
            value={value ?? ""}
            maxLength={max}
            rows={rows}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
          <Counter value={value} max={max} />
        </div>
      )}
    </EditorField>
  );
}

function Counter({ value, max }: { value: string | undefined; max: number }) {
  const length = value?.length ?? 0;
  // Solo aparece al acercarse al límite: antes es ruido.
  if (length < max * 0.8) return null;
  return (
    <span className={cn("self-end text-caption", length > max * 0.9 ? "text-warning" : "text-ink-subtle")}>
      {length}/{max}
    </span>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  description?: string;
}) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-4", disabled && "opacity-60")}>
      <span className="flex flex-col">
        <span className="font-semibold text-ink">{label}</span>
        {description ? <span className="text-body-sm text-ink-muted">{description}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="relative h-7.5 w-12.5 shrink-0 cursor-pointer appearance-none rounded-full bg-ink-subtle transition-colors before:absolute before:top-[3px] before:left-[3px] before:size-6 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5 motion-reduce:transition-none motion-reduce:before:transition-none"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

/** Lista repetible con agregar/quitar/mover (sin arrastrar: accesible por teclado). */
export function Repeater<T>({
  items,
  max,
  addLabel,
  onChange,
  createItem,
  renderItem,
}: {
  items: T[];
  max: number;
  addLabel: string;
  onChange: (items: T[]) => void;
  createItem: () => T;
  renderItem: (item: T, update: (item: T) => void, index: number) => ReactNode;
}) {
  const move = (from: number, to: number) => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    if (moved !== undefined) next.splice(to, 0, moved);
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-3">
      {items.map((item, index) => (
        <fieldset key={index} className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
          <legend className="sr-only">Elemento {index + 1}</legend>
          {renderItem(item, (updated) => onChange(items.map((current, i) => (i === index ? updated : current))), index)}
          <div className="flex flex-wrap gap-2">
            <SmallButton disabled={index === 0} onClick={() => move(index, index - 1)} label={`Subir elemento ${index + 1}`}>
              ↑
            </SmallButton>
            <SmallButton disabled={index === items.length - 1} onClick={() => move(index, index + 1)} label={`Bajar elemento ${index + 1}`}>
              ↓
            </SmallButton>
            <SmallButton onClick={() => onChange(items.filter((_, i) => i !== index))} label={`Quitar elemento ${index + 1}`}>
              Quitar
            </SmallButton>
          </div>
        </fieldset>
      ))}
      {items.length < max ? (
        <button
          type="button"
          onClick={() => onChange([...items, createItem()])}
          className="min-h-12 w-full rounded-lg border-2 border-dashed border-line-strong px-3 font-semibold text-primary hover:bg-primary-soft"
        >
          + {addLabel}
        </button>
      ) : (
        <p className="text-caption text-ink-muted">Máximo {max} elementos.</p>
      )}
    </div>
  );
}

export function SmallButton({
  children,
  onClick,
  disabled,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="min-h-10 min-w-10 rounded-md border border-line-strong bg-surface px-2 text-body-sm font-semibold text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
