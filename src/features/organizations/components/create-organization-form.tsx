"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { createInitialOrganization } from "../actions";

export function CreateOrganizationForm() {
  const { state, formAction, pending, values } = useFormAction(createInitialOrganization);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <Field
        label="Nombre de la organización"
        hint="Por ejemplo: “Boda de Mariana y Luis”."
        errors={fieldErrorsOf(state, "name")}
        required
      >
        {(control) => (
          <TextInput {...control} name="name" maxLength={80} autoComplete="organization" defaultValue={values.name} />
        )}
      </Field>
      <Button type="submit" loading={pending} fullWidth>
        Crear organización
      </Button>
    </form>
  );
}
