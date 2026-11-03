import { cn } from "@/lib/utils/cn";

/** Bloque de carga con la forma del contenido final (design-system.md §8.3). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-shimmer rounded-md bg-[linear-gradient(90deg,var(--color-surface-sunken)_0%,var(--color-paper)_50%,var(--color-surface-sunken)_100%)] bg-[length:200%_100%]",
        className,
      )}
    />
  );
}
