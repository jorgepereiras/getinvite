"use client";

import { useRouter } from "next/navigation";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { type SubscriptionStatus } from "../domain/subscription";

export type SubscriptionView = {
  eventId: string;
  status: SubscriptionStatus;
  untilLabel: string | null;
  defaultUntil: string;
  reference: string | null;
  history: { action: string; createdAt: string; untilLabel: string | null; reference: string | null; notes: string | null; actorEmail: string | null }[];
};

const STATUS: Record<SubscriptionStatus, { label: string; tone: BadgeTone }> = {
  none: { label: "Sin suscripción", tone: "warning" },
  active: { label: "Activa", tone: "success" },
  expired: { label: "Vencida", tone: "danger" },
  cancelled: { label: "Cancelada", tone: "neutral" },
};

const ACTIONS: Record<string, string> = { activated: "Activó", renewed: "Renovó", cancelled: "Canceló" };

/** Suscripción unitaria del evento (ADR-032): activar, renovar, cancelar e historial. */
export function SubscriptionPanel({
  subscription,
  action,
}: {
  subscription: SubscriptionView;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const router = useRouter();
  const { state, formAction, pending, values } = useFormAction(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.ok) router.refresh();
    return result;
  });
  const status = STATUS[subscription.status];
  const active = subscription.status === "active";

  return (
    <div className="flex flex-col gap-3" data-testid={`subscription-${subscription.eventId}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        {subscription.untilLabel && subscription.status !== "none" ? (
          <span className="text-body-sm text-ink-muted">
            {subscription.status === "cancelled" ? "Vigencia anterior" : "Hasta"}: {subscription.untilLabel}
          </span>
        ) : null}
        {subscription.reference ? <span className="text-body-sm text-ink-muted">· Ref.: {subscription.reference}</span> : null}
      </div>
      <FormStatus state={state} />
      <form action={formAction} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="eventId" value={subscription.eventId} />
        <Field label="Vigente hasta" errors={fieldErrorsOf(state, "until")} className="sm:w-44">
          {(control) => <TextInput {...control} name="until" type="date" defaultValue={values.until ?? subscription.defaultUntil} />}
        </Field>
        <Field label="Referencia de pago" errors={fieldErrorsOf(state, "reference")} className="flex-1">
          {(control) => <TextInput {...control} name="reference" maxLength={200} placeholder={subscription.reference ?? ""} defaultValue={values.reference} />}
        </Field>
        <Field label="Nota" errors={fieldErrorsOf(state, "notes")} className="flex-1">
          {(control) => <TextInput {...control} name="notes" maxLength={500} defaultValue={values.notes} />}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" name="intent" value="activate" size="sm" loading={pending}>
            {active ? "Renovar" : "Activar"}
          </Button>
          {active ? (
            <Button
              type="submit"
              name="intent"
              value="cancel"
              size="sm"
              variant="ghost"
              onClick={(event) => {
                if (!window.confirm("¿Cancelar la suscripción? Si la invitación está publicada, se pausará.")) event.preventDefault();
              }}
            >
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>
      {subscription.history.length ? (
        <details className="text-body-sm">
          <summary className="cursor-pointer font-semibold text-primary">Historial ({subscription.history.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {subscription.history.map((entry, index) => (
              <li key={index} className="text-ink-muted">
                {entry.createdAt} · <span className="font-semibold text-ink">{ACTIONS[entry.action] ?? entry.action}</span>
                {entry.untilLabel ? ` hasta ${entry.untilLabel}` : ""}
                {entry.reference ? ` · Ref.: ${entry.reference}` : ""}
                {entry.notes ? ` · ${entry.notes}` : ""}
                {entry.actorEmail ? ` · ${entry.actorEmail}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
