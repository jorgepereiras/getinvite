import { BRAND_NAME, BRAND_SLOGAN } from "@/lib/brand";
import { cn } from "@/lib/utils/cn";

/**
 * Wordmark tipográfico provisional de getinvite. El logotipo oficial
 * (docs/ux/logo.jpg) se integrará cuando existan versiones vectoriales.
 */
export function Wordmark({
  size = "md",
  withSlogan = false,
  className,
}: {
  size?: "sm" | "md" | "lg";
  withSlogan?: boolean;
  className?: string;
}) {
  const sizes = { sm: "text-title", md: "text-display-md", lg: "text-display-lg" } as const;
  return (
    <span className={cn("inline-flex flex-col leading-none", className)}>
      <span className={cn("font-display font-semibold italic tracking-tight", sizes[size])}>
        {BRAND_NAME}
      </span>
      {withSlogan ? (
        <span className="mt-2 text-caption tracking-[0.18em] uppercase opacity-80">
          · {BRAND_SLOGAN.toLowerCase()} ·
        </span>
      ) : null}
    </span>
  );
}
