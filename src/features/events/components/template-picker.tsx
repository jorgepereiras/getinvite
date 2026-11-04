"use client";

import { Button } from "@/components/ui/button";
import { FormStatus, fieldErrorsOf } from "@/components/ui/form-status";
import { RadioCard } from "@/components/ui/radio-card";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";
import { type TemplateManifest, templateSwatches } from "@/templates/registry";

/** P-07 Selector de plantillas (sin editor: solo elige el diseño base). */
export function TemplatePicker({
  action,
  eventId,
  templates,
  currentId,
  next,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  eventId: string;
  templates: TemplateManifest[];
  currentId: string | null;
  next: "overview" | "settings";
  submitLabel: string;
}) {
  const { state, formAction, pending } = useFormAction(action);
  const errors = fieldErrorsOf(state, "templateId");

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <FormStatus state={state} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="next" value={next} />
      <fieldset className="grid gap-4 md:grid-cols-2" aria-describedby={errors ? "template-error" : undefined}>
        <legend className="sr-only">Diseño de la invitación</legend>
        {templates.map((template) => (
          <RadioCard
            key={template.id}
            name="templateId"
            value={template.id}
            defaultChecked={template.id === currentId}
            required
            title={template.name}
            description={
              <>
                {template.tagline}
                {template.id === currentId ? <strong className="mt-1 block text-primary">En uso</strong> : null}
              </>
            }
            media={
              <span className="flex h-24 overflow-hidden rounded-md" aria-hidden="true">
                {templateSwatches(template).map((color) => (
                  <span key={color} className="flex-1" style={{ backgroundColor: color }} />
                ))}
              </span>
            }
          />
        ))}
      </fieldset>
      {errors ? (
        <p id="template-error" className="text-body-sm font-medium text-danger">
          {errors.join(" ")}
        </p>
      ) : null}
      <Button type="submit" loading={pending} className="self-end">
        {submitLabel}
      </Button>
    </form>
  );
}
