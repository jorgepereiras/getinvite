"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { RadioCard } from "@/components/ui/radio-card";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { checkSlugAvailability } from "../actions";
import { DEFAULT_TIMEZONE, SUGGESTED_TIMEZONES } from "../domain/datetime";
import { slugify } from "../domain/slug";
import { EVENT_TYPE_LABELS, type EventTypeId } from "../domain/status";

type SlugStatus = "idle" | "checking" | "available" | "taken" | "invalid";

/**
 * P-06 Crear evento — asistente guiado.
 * Paso 1: tipo · Paso 2: datos esenciales (crea el evento en borrador) ·
 * Paso 3 (página siguiente): diseño.
 */
export function CreateEventWizard({
  action,
  siteHost,
  allTimezones,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  siteHost: string;
  allTimezones: string[];
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [type, setType] = useState<EventTypeId | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>("idle");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const { state, formAction, pending, values } = useFormAction(action);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Al cambiar de paso, el foco va al título del paso (lectores de pantalla).
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  // Comprobación de disponibilidad del enlace (debounce 400 ms).
  useEffect(() => {
    if (!slug) return;
    const handle = setTimeout(async () => {
      setSlugStatus("checking");
      const result = await checkSlugAvailability(slug);
      setSlugStatus(result.status);
      setSuggestions(result.suggestions);
    }, 400);
    return () => clearTimeout(handle);
  }, [slug]);

  const onNameChange = (value: string) => {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  };

  return (
    <div className="flex flex-col gap-8">
      <p className="text-label font-semibold tracking-[0.06em] text-ink-muted uppercase" aria-live="polite">
        Paso {step} de 3
      </p>

      {step === 1 ? (
        <fieldset className="flex flex-col gap-6">
          <legend className="contents">
            <h1 ref={headingRef} tabIndex={-1} className="font-display text-display-lg font-medium text-ink outline-none">
              ¿Qué vamos a celebrar?
            </h1>
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["wedding", "xv"] as const).map((option) => (
              <RadioCard
                key={option}
                name="type-choice"
                value={option}
                checked={type === option}
                onChange={() => setType(option)}
                title={EVENT_TYPE_LABELS[option]}
                description={
                  option === "wedding"
                    ? "Invitación para tu boda con confirmación por familia."
                    : "Invitación para unos XV años con confirmación por familia."
                }
                media={option === "wedding" ? <RingsArt /> : <TiaraArt />}
              />
            ))}
          </div>
          <Button className="self-end" disabled={!type} onClick={() => setStep(2)}>
            Continuar
          </Button>
        </fieldset>
      ) : (
        <form action={formAction} noValidate className="flex flex-col gap-6">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-display-lg font-medium text-ink outline-none">
            Los datos esenciales
          </h1>
          <FormStatus state={state} />
          <input type="hidden" name="type" value={type ?? values.type ?? ""} />

          <Field
            label="Nombre del evento"
            hint="Solo lo ves tú y tu equipo. Por ejemplo: “Boda Mariana y Luis”."
            errors={fieldErrorsOf(state, "name")}
            required
          >
            {(control) => (
              <TextInput
                {...control}
                name="name"
                maxLength={100}
                value={name || values.name || ""}
                onChange={(event) => onNameChange(event.target.value)}
              />
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha" hint="Podrás cambiarla después." errors={fieldErrorsOf(state, "date")} required>
              {(control) => <TextInput {...control} name="date" type="date" defaultValue={values.date} />}
            </Field>
            <Field label="Hora de inicio" errors={fieldErrorsOf(state, "time")} required>
              {(control) => <TextInput {...control} name="time" type="time" defaultValue={values.time ?? "18:00"} />}
            </Field>
          </div>

          <Field label="Zona horaria" hint="Las horas se mostrarán a tus invitados en esta zona." errors={fieldErrorsOf(state, "timezone")} required>
            {(control) => (
              <select
                {...control}
                name="timezone"
                defaultValue={values.timezone ?? DEFAULT_TIMEZONE}
                className="h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink"
              >
                <optgroup label="México">
                  {SUGGESTED_TIMEZONES.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Otras zonas">
                  {allTimezones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replace(/_/g, " ")}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}
          </Field>

          <Field
            label="Enlace de tu invitación"
            hint="Podrás cambiarlo mientras el evento esté en borrador."
            errors={fieldErrorsOf(state, "slug")}
            required
          >
            {(control) => (
              <div className="flex flex-col gap-2">
                <div className="flex items-stretch overflow-hidden rounded-md border border-line-strong bg-surface focus-within:outline-2 focus-within:outline-primary">
                  <span className="hidden items-center bg-surface-sunken px-3 text-body-sm text-ink-muted sm:flex">
                    {siteHost}/e/
                  </span>
                  <input
                    {...control}
                    name="slug"
                    value={slug || values.slug || ""}
                    onChange={(event) => {
                      setSlugEdited(true);
                      setSlug(event.target.value.toLowerCase());
                    }}
                    maxLength={60}
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-12 min-w-0 flex-1 bg-transparent px-3 text-body text-ink outline-none"
                  />
                </div>
                <SlugHint status={slugStatus} suggestions={suggestions} onPick={(value) => { setSlugEdited(true); setSlug(value); }} />
              </div>
            )}
          </Field>

          <Field
            label="Descripción interna (opcional)"
            hint="Notas para tu equipo. Tus invitados no la verán."
            errors={fieldErrorsOf(state, "description")}
          >
            {(control) => (
              <textarea
                {...control}
                name="description"
                maxLength={500}
                rows={3}
                defaultValue={values.description}
                className="w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-body text-ink"
              />
            )}
          </Field>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}>
              Atrás
            </Button>
            <Button type="submit" loading={pending}>
              Crear evento
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function SlugHint({
  status,
  suggestions,
  onPick,
}: {
  status: SlugStatus;
  suggestions: string[];
  onPick: (value: string) => void;
}) {
  return (
    <div aria-live="polite" className="text-body-sm">
      {status === "checking" ? <span className="text-ink-muted">Comprobando disponibilidad…</span> : null}
      {status === "available" ? <span className="font-medium text-success">✓ Disponible</span> : null}
      {status === "invalid" ? (
        <span className="text-warning">Usa 3 a 60 caracteres: minúsculas, números y guiones.</span>
      ) : null}
      {status === "taken" ? (
        <span className="flex flex-wrap items-center gap-2 text-danger">
          Ese enlace ya está en uso.
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onPick(suggestion)}
              className="rounded-sm bg-primary-soft px-2 py-1 font-semibold text-primary"
            >
              {suggestion}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  );
}

function RingsArt() {
  return (
    <svg aria-hidden="true" width="72" height="44" viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-champagne">
      <circle cx="36" cy="36" r="20" />
      <circle cx="60" cy="36" r="20" />
    </svg>
  );
}

function TiaraArt() {
  return (
    <svg aria-hidden="true" width="72" height="44" viewBox="0 0 96 64" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-champagne">
      <path d="M14 50l8-28 14 16 12-26 12 26 14-16 8 28z" />
      <path d="M14 56h68" />
    </svg>
  );
}
