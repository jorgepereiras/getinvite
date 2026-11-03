import { type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  InfoIcon,
  XCircleIcon,
} from "./icons";

type AlertTone = "info" | "success" | "warning" | "danger";

const styles: Record<AlertTone, { box: string; Icon: typeof InfoIcon }> = {
  info: { box: "border-info/30 bg-info-soft text-info", Icon: InfoIcon },
  success: {
    box: "border-success/30 bg-success-soft text-success",
    Icon: CheckCircleIcon,
  },
  warning: {
    box: "border-warning/30 bg-warning-soft text-warning",
    Icon: AlertTriangleIcon,
  },
  danger: {
    box: "border-danger/30 bg-danger-soft text-danger",
    Icon: XCircleIcon,
  },
};

type InlineAlertProps = {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** Mensaje persistente en página. `danger` se anuncia de inmediato (role="alert"). */
export function InlineAlert({
  tone = "info",
  title,
  children,
  action,
  className,
}: InlineAlertProps) {
  const { box, Icon } = styles[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-md border p-4", box, className)}
    >
      <Icon className="mt-0.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="text-body-sm text-ink">{children}</div> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
