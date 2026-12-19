"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { type MessageKind, renderTemplate, TEMPLATE_MAX_LENGTH, type TemplateValues, validateTemplate, VARIABLE_LABELS, variablesFor } from "../domain/whatsapp";

/**
 * Mensaje de WhatsApp del evento (RN-66): variables cerradas que se insertan
 * con un toque y vista previa con un grupo de ejemplo.
 */
export function TemplateEditor({
  eventId,
  kind = "invitation",
  initial,
  isDefault,
  sample,
  action,
}: {
  eventId: string;
  kind?: MessageKind;
  initial: string;
  isDefault: boolean;
  sample: TemplateValues;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const { state, formAction, pending } = useFormAction(action);
  const [text, setText] = useState(initial);
  // Tras guardar o restablecer, el servidor envía el valor vigente.
  const [savedInitial, setSavedInitial] = useState(initial);
  if (initial !== savedInitial) {
    setSavedInitial(initial);
    setText(initial);
  }
  const area = useRef<HTMLTextAreaElement>(null);
  const errors = text === initial ? [] : validateTemplate(text, kind);

  function insert(name: string) {
    const element = area.current;
    const token = `{${name}}`;
    if (!element) return setText((current) => current + token);
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const next = text.slice(0, start) + token + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="whatsapp-template" className="text-body-sm font-semibold text-ink">
          Mensaje
        </label>
        <textarea
          id="whatsapp-template"
          ref={area}
          name="template"
          rows={7}
          maxLength={TEMPLATE_MAX_LENGTH}
          value={text}
          data-initial={initial}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={errors.length > 0 || undefined}
          className="w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-body text-ink aria-invalid:border-danger"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-muted">
          <span>
            {text.length}/{TEMPLATE_MAX_LENGTH}
            {isDefault ? " · mensaje predeterminado" : ""}
          </span>
        </div>
        {[...errors, ...(fieldErrorsOf(state, "template") ?? [])].map((error) => (
          <p key={error} className="text-body-sm font-medium text-danger">
            {error}
          </p>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-body-sm font-semibold text-ink">Insertar variable</span>
        <div className="flex flex-wrap gap-2">
          {variablesFor(kind).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => insert(name)}
              title={VARIABLE_LABELS[name]}
              className="h-9 rounded-full border border-line-strong bg-surface px-3 font-mono text-body-sm text-ink hover:bg-paper"
            >
              {`{${name}}`}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-body-sm font-semibold text-ink">Vista previa (grupo de ejemplo)</span>
        <p className="rounded-lg bg-[#e7f6e9] p-4 text-body-sm whitespace-pre-line text-ink" data-testid="template-preview">
          {renderTemplate(text, sample)}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="intent" value="save" loading={pending} disabled={errors.length > 0}>
          Guardar mensaje
        </Button>
        {!isDefault ? (
          <Button type="submit" name="intent" value="reset" variant="ghost">
            Restablecer predeterminado
          </Button>
        ) : null}
      </div>
    </form>
  );
}
