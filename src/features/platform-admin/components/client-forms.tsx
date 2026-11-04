"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useFormAction } from "@/components/ui/use-form-action";
import { DEFAULT_TIMEZONE, SUGGESTED_TIMEZONES } from "@/features/events/domain/datetime";
import { EVENT_TYPE_LABELS } from "@/features/events/domain/status";
import { type ActionResult, type FormState } from "@/lib/errors/action-result";
import { type ClientCredentials } from "../actions";

const selectClass = "h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink aria-invalid:border-danger";

type Values = Record<string, string>;

/** Datos del evento + suscripción opcional (alta de cliente y "Agregar evento"). */
function EventFields({ state, values }: { state: FormState<unknown>; values: Values }) {
  const [activate, setActivate] = useState(values.activate === "on" || values.activate === undefined);
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-subtitle font-semibold text-ink">Evento</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo" errors={fieldErrorsOf(state, "type")} required>
          {(control) => (
            <select {...control} name="type" defaultValue={values.type ?? "wedding"} className={selectClass}>
              {Object.entries(EVENT_TYPE_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Nombre del evento" hint="Por ejemplo: “Boda de Ana y Diego”." errors={fieldErrorsOf(state, "eventName")} required>
          {(control) => <TextInput {...control} name="eventName" maxLength={80} defaultValue={values.eventName} />}
        </Field>
        <Field label="Fecha" errors={fieldErrorsOf(state, "date")} required>
          {(control) => <TextInput {...control} name="date" type="date" defaultValue={values.date} />}
        </Field>
        <Field label="Hora" errors={fieldErrorsOf(state, "time")} required>
          {(control) => <TextInput {...control} name="time" type="time" defaultValue={values.time ?? "18:00"} />}
        </Field>
        <Field label="Zona horaria" errors={fieldErrorsOf(state, "timezone")} required>
          {(control) => (
            <select {...control} name="timezone" defaultValue={values.timezone ?? DEFAULT_TIMEZONE} className={selectClass}>
              {SUGGESTED_TIMEZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Enlace (opcional)" hint="Se genera del nombre si lo dejas vacío. Ej.: ana-y-diego-2027." errors={fieldErrorsOf(state, "slug")}>
          {(control) => <TextInput {...control} name="slug" maxLength={60} autoCapitalize="none" defaultValue={values.slug} />}
        </Field>
      </div>

      <div className="flex flex-col gap-4 rounded-md border border-line bg-paper p-4">
        <label className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink">
          <input type="checkbox" name="activate" checked={activate} onChange={(event) => setActivate(event.target.checked)} className="size-5 accent-primary" />
          Activar la suscripción del evento ahora
        </label>
        {activate ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vigente hasta" hint="Vacío = 30 días después del evento." errors={fieldErrorsOf(state, "until")}>
              {(control) => <TextInput {...control} name="until" type="date" defaultValue={values.until} />}
            </Field>
            <Field label="Referencia de pago" hint="Privada. Ej.: transferencia 12/11." errors={fieldErrorsOf(state, "reference")}>
              {(control) => <TextInput {...control} name="reference" maxLength={200} defaultValue={values.reference} />}
            </Field>
          </div>
        ) : (
          <p className="text-body-sm text-ink-muted">El cliente podrá configurar su invitación, pero no publicarla hasta que actives la suscripción.</p>
        )}
      </div>
    </fieldset>
  );
}

/** Alta de cliente: usuario + organización + primer evento. */
export function CreateClientForm({ action }: { action: (prev: FormState<ClientCredentials>, formData: FormData) => Promise<FormState<ClientCredentials>> }) {
  const { state, formAction, pending, values } = useFormAction(action);
  if (state?.ok) return <CredentialsCard credentials={state.data} />;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormStatus state={state} />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-subtitle font-semibold text-ink">Cliente</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre completo" errors={fieldErrorsOf(state, "fullName")} required>
            {(control) => <TextInput {...control} name="fullName" maxLength={80} autoComplete="off" defaultValue={values.fullName} />}
          </Field>
          <Field label="Correo (será su usuario)" errors={fieldErrorsOf(state, "email")} required>
            {(control) => <TextInput {...control} name="email" type="email" inputMode="email" autoComplete="off" defaultValue={values.email} />}
          </Field>
          <Field label="Nombre de la organización (opcional)" hint="Vacío = nombre del cliente. No lo verán sus invitados." errors={fieldErrorsOf(state, "organizationName")}>
            {(control) => <TextInput {...control} name="organizationName" maxLength={80} defaultValue={values.organizationName} />}
          </Field>
        </div>
      </fieldset>
      <EventFields state={state} values={values} />
      <Button type="submit" loading={pending} className="self-start">
        Crear cliente y evento
      </Button>
    </form>
  );
}

/** Nuevo evento para una organización existente. */
export function AddEventForm({
  organizationId,
  action,
}: {
  organizationId: string;
  action: (prev: FormState<{ eventId: string }>, formData: FormData) => Promise<FormState<{ eventId: string }>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { state, formAction, pending, values } = useFormAction(async (prev: FormState<{ eventId: string }>, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.ok) {
      setOpen(false);
      router.refresh();
    }
    return result;
  });

  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        {state?.ok ? <InlineAlert tone="success" title={state.message ?? "Evento creado."} /> : null}
        <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
          + Agregar evento
        </Button>
      </div>
    );
  }
  return (
    <form action={formAction} noValidate className="flex flex-col gap-5 rounded-lg border border-dashed border-line-strong bg-surface p-4">
      <FormStatus state={state} />
      <input type="hidden" name="organizationId" value={organizationId} />
      <EventFields state={state} values={values} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>
          Crear evento
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function credentialsText(credentials: { fullName?: string; email: string; password: string; loginUrl: string }) {
  return [
    `Hola${credentials.fullName ? ` ${credentials.fullName.split(" ")[0]}` : ""}, ya puedes configurar tu invitación en getinvite:`,
    credentials.loginUrl,
    `Usuario: ${credentials.email}`,
    `Contraseña temporal: ${credentials.password}`,
    "Al entrar te pediremos crear tu propia contraseña.",
  ].join("\n");
}

/** Credenciales para entregar al cliente. Se muestran UNA sola vez. */
export function CredentialsCard({
  credentials,
}: {
  credentials: { fullName?: string; email: string; password: string; loginUrl: string; organizationId?: string };
}) {
  const [copied, setCopied] = useState(false);
  const text = credentialsText(credentials);
  return (
    <div className="flex flex-col gap-4 rounded-lg border-2 border-success bg-surface p-5" data-testid="client-credentials">
      <InlineAlert tone="success" title="Listo. Entrega estos datos al cliente.">
        La contraseña no se volverá a mostrar. Al entrar, el cliente deberá crear una propia.
      </InlineAlert>
      <dl className="grid gap-2 text-body sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <dt className="text-ink-muted">Entrar en</dt>
        <dd className="break-all">{credentials.loginUrl}</dd>
        <dt className="text-ink-muted">Usuario</dt>
        <dd className="break-all font-semibold" data-testid="credential-email">
          {credentials.email}
        </dd>
        <dt className="text-ink-muted">Contraseña temporal</dt>
        <dd className="font-mono text-title font-semibold tracking-wide" data-testid="credential-password">
          {credentials.password}
        </dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "✓ Copiado" : "Copiar mensaje"}
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-body-sm font-semibold text-ink hover:bg-paper"
        >
          Enviar por WhatsApp
        </a>
        {credentials.organizationId ? (
          <Link href={`/admin/organizations/${credentials.organizationId}`} className="inline-flex h-9 items-center px-2 text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
            Ver organización
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** Genera una contraseña temporal nueva para un usuario (p. ej. la olvidó). */
export function ResetPasswordButton({
  userId,
  email,
  action,
}: {
  userId: string;
  email: string;
  action: (input: unknown) => Promise<ActionResult<{ password: string; email: string; loginUrl: string }>>;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult<{ password: string; email: string; loginUrl: string }> | null>(null);
  if (result?.ok) return <CredentialsCard credentials={result.data} />;
  return (
    <div className="flex flex-col gap-2">
      <Button
        size="sm"
        variant="ghost"
        loading={pending}
        onClick={() => {
          if (!window.confirm(`¿Generar una contraseña temporal nueva para ${email}? La actual dejará de funcionar.`)) return;
          startTransition(async () => setResult(await action({ userId })));
        }}
      >
        Nueva contraseña temporal
      </Button>
      {result && !result.ok ? <InlineAlert tone="danger" title={result.error.message} /> : null}
    </div>
  );
}
