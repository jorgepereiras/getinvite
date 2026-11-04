"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { useFormAction } from "@/components/ui/use-form-action";
import { sendPasswordChangeLink, updateProfile } from "../actions";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const { state, formAction, pending, values } = useFormAction(updateProfile);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5 sm:max-w-md">
      <FormStatus state={state} />
      <Field label="Tu nombre" errors={fieldErrorsOf(state, "fullName")} required>
        {(control) => (
          <TextInput {...control} name="fullName" maxLength={80} autoComplete="name" defaultValue={values.fullName ?? fullName} />
        )}
      </Field>
      <Field label="Correo electrónico" hint="El correo no se puede cambiar por ahora.">
        {(control) => <TextInput {...control} value={email} readOnly disabled />}
      </Field>
      <Button type="submit" loading={pending} className="self-start">
        Guardar cambios
      </Button>
    </form>
  );
}

export function PasswordChangeForm() {
  const { state, formAction, pending } = useFormAction(sendPasswordChangeLink);

  return (
    <form action={formAction} className="flex flex-col gap-4 sm:max-w-md">
      <FormStatus state={state} />
      <p className="text-body-sm text-ink-muted">
        Te enviaremos un enlace a tu correo para elegir una nueva contraseña.
      </p>
      <Button type="submit" variant="secondary" loading={pending} className="self-start">
        Enviar enlace para cambiar contraseña
      </Button>
    </form>
  );
}
