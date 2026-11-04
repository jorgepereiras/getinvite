"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { fieldErrorsOf, FormStatus } from "@/components/ui/form-status";
import { PasswordInput } from "@/components/ui/password-input";
import { useFormAction } from "@/components/ui/use-form-action";
import { ROUTES } from "@/lib/auth/redirects";
import { signIn } from "../actions";

export function SignInForm({ next }: { next?: string }) {
  const { state, formAction, pending, values } = useFormAction(signIn, { discard: ["password"] });

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormStatus state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}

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

      <Field label="Contraseña" errors={fieldErrorsOf(state, "password")} required>
        {(control) => (
          <PasswordInput {...control} name="password" autoComplete="current-password" />
        )}
      </Field>

      <Link
        href={ROUTES.forgotPassword}
        className="-mt-2 self-start text-body-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        ¿Olvidaste tu contraseña?
      </Link>

      <Button type="submit" loading={pending} fullWidth>
        Iniciar sesión
      </Button>
    </form>
  );
}
