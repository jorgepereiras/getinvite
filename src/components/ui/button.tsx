import { type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";
import { Spinner } from "./spinner";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "celebrate";
export type ButtonSize = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap " +
  "transition-[background-color,border-color,color,box-shadow] duration-150 ease-out " +
  "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-white shadow-sm hover:bg-primary-hover active:bg-primary-hover",
  secondary:
    "border border-line-strong bg-surface text-ink hover:border-ink-subtle hover:bg-paper",
  ghost: "text-ink hover:bg-surface-sunken",
  danger: "bg-danger text-white shadow-sm hover:brightness-95",
  // Solo para "Publicar": ciruela con filete champagne (design-system.md §8.1).
  celebrate:
    "bg-primary text-white shadow-md ring-2 ring-champagne ring-offset-2 ring-offset-paper hover:bg-primary-hover",
};

const sizes: Record<ButtonSize, string> = {
  md: "h-11 px-5 text-body",
  sm: "h-9 px-4 text-body-sm",
};

/** Clases de botón reutilizables (p. ej. en enlaces con aspecto de botón). */
export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(
    base,
    variants[variant],
    sizes[size],
    fullWidth && "w-full",
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Muestra un spinner, conserva el ancho y bloquea nuevos clics. */
  loading?: boolean;
};

export function Button({
  variant,
  size,
  fullWidth,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {loading ? <Spinner size={size === "sm" ? 16 : 18} /> : null}
      {children}
    </button>
  );
}
