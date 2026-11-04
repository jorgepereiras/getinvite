"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/ui/use-form-action";
import { updatePassword } from "../actions";

export function NewPasswordForm() {
  const { state, formAction, pending } = useFormAction(updatePassword, {
    discard: ["password", "confirmPassword"],
  });

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      <Field
        label="Nueva contraseña"
        hint="Mínimo 8 caracteres, con letras y números."
        errors={fieldErrorsOf(state, "password")}
        required
      >
        {(control) => <PasswordInput {...control} name="password" autoComplete="new-password" maxLength={72} />}
      </Field>
      <Field label="Confirma la contraseña" errors={fieldErrorsOf(state, "confirmPassword")} required>
        {(control) => (
          <PasswordInput {...control} name="confirmPassword" autoComplete="new-password" maxLength={72} />
        )}
      </Field>
      <Button type="submit" loading={pending} fullWidth>
        Guardar contraseña
      </Button>
    </form>
  );
}
