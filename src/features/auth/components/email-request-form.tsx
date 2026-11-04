"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { type FormState } from "@/lib/errors/action-result";

/**
 * Formulario de un solo correo: recuperación de contraseña y reenvío de confirmación.
 * Tras el éxito se oculta el formulario y queda solo el mensaje (idéntico exista o no la cuenta).
 */
export function EmailRequestForm({
  action,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
}) {
  const { state, formAction, pending, values } = useFormAction(action);

  if (state?.ok) return <FormStatus state={state} />;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <Field label="Correo electrónico" errors={fieldErrorsOf(state, "email")} required>
        {(control) => (
          <TextInput
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            defaultValue={values.email}
          />
        )}
      </Field>
      <Button type="submit" loading={pending} fullWidth>
        {submitLabel}
      </Button>
    </form>
  );
}
