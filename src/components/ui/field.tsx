"use client";

import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils/cn";

type FieldProps = {
  label: string;
  /** Texto de ayuda permanente bajo el control. */
  hint?: string;
  /** Mensajes de error del servidor o del cliente. */
  errors?: string[];
  required?: boolean;
  /** Recibe los atributos de accesibilidad que debe aplicar el control. */
  children: (control: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    required?: boolean;
  }) => ReactNode;
  className?: string;
};

/**
 * Client Component: recibe una función como children (render prop), por lo que
 * debe usarse dentro de formularios cliente (ADR-009: useActionState).
 *
 * Envoltorio de campo: etiqueta siempre visible + control + ayuda + error
 * (design-system.md §8.2). Sin dependencias de librerías de formularios.
 */
export function Field({
  label,
  hint,
  errors,
  required,
  children,
  className,
}: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = errors?.length ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-body-sm font-semibold text-ink">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": errorId ? true : undefined,
        required,
      })}
      {hint ? (
        <p id={hintId} className="text-body-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {errorId ? (
        <p id={errorId} className="text-body-sm font-medium text-danger">
          {errors?.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

/** Campo de texto base: 48 px de alto y 16 px de fuente (evita zoom en iOS). */
export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-12 w-full rounded-md border border-line-strong bg-surface px-4 text-body text-ink",
        "placeholder:text-ink-subtle",
        "aria-invalid:border-danger",
        "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}
