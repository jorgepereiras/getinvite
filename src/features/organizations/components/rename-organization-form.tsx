"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { renameOrganization } from "../actions";

/**
 * Solo se renderiza para owners; la acción vuelve a verificar el rol en servidor
 * y RLS lo garantiza en la base. El id viaja en el formulario pero el servidor
 * lo contrasta con la membresía real del usuario.
 */
export function RenameOrganizationForm({
  organizationId,
  currentName,
}: {
  organizationId: string;
  currentName: string;
}) {
  const { state, formAction, pending, values } = useFormAction(renameOrganization);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4 sm:max-w-md">
      <FormStatus state={state} />
      <input type="hidden" name="organizationId" value={organizationId} />
      <Field label="Nombre de la organización" errors={fieldErrorsOf(state, "name")} required>
        {(control) => (
          <TextInput
            {...control}
            name="name"
            maxLength={80}
            defaultValue={values.name ?? currentName}
          />
        )}
      </Field>
      <Button type="submit" loading={pending} className="self-start">
        Guardar cambios
      </Button>
    </form>
  );
}
