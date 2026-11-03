import Link from "next/link";
import { type ComponentProps } from "react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button";

type LinkButtonProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

/** Navegación con apariencia de botón (usa <Link>, no <button>). */
export function LinkButton({
  variant = "secondary",
  size,
  fullWidth,
  className,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    />
  );
}
