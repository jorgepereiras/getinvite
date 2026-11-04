import { type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Tarjeta seleccionable grande (design-system.md §8.2). Es un <input type="radio">
 * real: navegable con flechas, con foco visible y estado anunciado.
 */
export function RadioCard({
  title,
  description,
  media,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "title"> & {
  title: string;
  description?: ReactNode;
  media?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "group relative flex cursor-pointer flex-col gap-3 rounded-lg border-2 border-line bg-surface p-5 shadow-sm transition-colors",
        "hover:border-line-strong has-[:checked]:border-primary has-[:checked]:bg-primary-soft",
        "has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne",
        className,
      )}
    >
      <input type="radio" className="peer sr-only" {...props} />
      {media}
      <span className="flex items-center justify-between gap-3">
        <span className="font-display text-title font-medium text-ink">{title}</span>
        <span
          aria-hidden="true"
          className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-line-strong peer-checked:border-primary"
        >
          <span className="size-2.5 rounded-full bg-primary opacity-0 group-has-[:checked]:opacity-100" />
        </span>
      </span>
      {description ? <span className="text-body-sm text-ink-muted">{description}</span> : null}
    </label>
  );
}
