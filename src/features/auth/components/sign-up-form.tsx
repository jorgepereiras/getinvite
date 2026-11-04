"use client";

import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/ui/use-form-action";
import { signUp } from "../actions";

export function SignUpForm() {
  const { state, formAction, pending, values } = useFormAction(signUp, { discard: ["password"] });
  const termsErrors = fieldErrorsOf(state, "acceptTerms");

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />

      <Field label="Tu nombre" errors={fieldErrorsOf(state, "fullName")} required>
        {(control) => (
          <TextInput {...control} name="fullName" autoComplete="name" maxLength={80} defaultValue={values.fullName} />
        )}
      </Field>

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

      <Field
        label="Contraseña"
        hint="Mínimo 8 caracteres, con letras y números."
        errors={fieldErrorsOf(state, "password")}
        required
      >
        {(control) => <PasswordInput {...control} name="password" autoComplete="new-password" maxLength={72} />}
      </Field>

      <Field
        label="Nombre de tu organización (opcional)"
        hint="Por ejemplo: “Boda de Mariana y Luis” o tu nombre. Podrás cambiarlo después."
        errors={fieldErrorsOf(state, "organizationName")}
      >
        {(control) => (
          <TextInput
            {...control}
            name="organizationName"
            autoComplete="organization"
            maxLength={80}
            defaultValue={values.organizationName}
          />
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <label className="flex items-start gap-3 text-body-sm text-ink">
          <input
            type="checkbox"
            name="acceptTerms"
            defaultChecked={values.acceptTerms === "on"}
            aria-invalid={termsErrors ? true : undefined}
            aria-describedby={termsErrors ? "accept-terms-error" : undefined}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span>Acepto los términos del servicio y el aviso de privacidad.</span>
        </label>
        {termsErrors ? (
          <p id="accept-terms-error" className="text-body-sm font-medium text-danger">
            {termsErrors.join(" ")}
          </p>
        ) : null}
      </div>

      <Button type="submit" loading={pending} fullWidth>
        Crear cuenta
      </Button>
    </form>
  );
}
