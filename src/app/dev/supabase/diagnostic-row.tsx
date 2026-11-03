import { CheckCircleIcon, XCircleIcon } from "@/components/ui/icons";

/** Fila de resultado del diagnóstico (usada por el servidor y el navegador). */
export function DiagnosticRow({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="flex gap-3">
      {ok ? (
        <CheckCircleIcon className="mt-0.5 shrink-0 text-success" />
      ) : (
        <XCircleIcon className="mt-0.5 shrink-0 text-danger" />
      )}
      <div className="flex flex-col">
        <span className="font-semibold text-ink">
          {label}: <span className={ok ? "text-success" : "text-danger"}>{ok ? "OK" : "Falla"}</span>
        </span>
        <span className="text-body-sm break-words text-ink-muted">{detail}</span>
      </div>
    </div>
  );
}
