import { type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type EmptyStateProps = {
  /** Ilustración o icono decorativo. */
  illustration?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

/** Estado vacío dentro de una página (design-system.md §8.3). */
export function EmptyState({
  illustration,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-12 text-center",
        className,
      )}
    >
      {illustration ? (
        <div className="text-champagne" aria-hidden="true">
          {illustration}
        </div>
      ) : null}
      <h2 className="font-display text-display-md font-medium text-ink">
        {title}
      </h2>
      {description ? (
        <p className="max-w-sm text-pretty text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
