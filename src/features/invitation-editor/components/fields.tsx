"use client";

import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Campos controlados del editor (configuración estructurada: cada campo
 * corresponde a una clave del esquema de la sección; no hay texto libre con formato).
 */

const inputClass =
  "w-full rounded-md border border-line-strong bg-surface px-3 py-2.5 text-body text-ink aria-invalid:border-danger";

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
      <label htmlFor={id} className="text-body-sm font-semibold text-ink">
        {label}
      </label>
      {children(id)}
      {hint ? <p className="text-caption text-ink-muted">{hint}</p> : null}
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
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  max: number;
  rows?: number;
  hint?: string;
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
    <label className={cn("flex items-start justify-between gap-4", disabled && "opacity-60")}>
      <span className="flex flex-col">
        <span className="text-body-sm font-semibold text-ink">{label}</span>
        {description ? <span className="text-caption text-ink-muted">{description}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="mt-1 size-5 shrink-0 accent-primary"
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
        <fieldset key={index} className="flex flex-col gap-3 rounded-md border border-line bg-paper p-3">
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
          className="self-start rounded-md border border-dashed border-line-strong px-3 py-2 text-body-sm font-semibold text-primary hover:bg-primary-soft"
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
      className="min-h-9 min-w-9 rounded-md border border-line-strong bg-surface px-2 text-body-sm font-semibold text-ink hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
