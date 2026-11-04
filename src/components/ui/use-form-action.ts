"use client";

import { useActionState, useState } from "react";
import { type FormState } from "@/lib/errors/action-result";

type FormAction<T> = (prev: FormState<T>, formData: FormData) => Promise<FormState<T>>;

/**
 * `useActionState` + conservación de los valores enviados.
 *
 * React 19 restablece los campos de un <form action> tras cada envío. Para que el
 * usuario no pierda lo escrito cuando hay errores, se guardan los valores enviados
 * (excepto los campos indicados en `discard`, p. ej. contraseñas) y se usan como
 * `defaultValue` de los campos.
 */
export function useFormAction<T>(
  action: FormAction<T>,
  { discard = [] }: { discard?: string[] } = {},
) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<FormState<T>, FormData>(
    async (prev, formData) => {
      const next: Record<string, string> = {};
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string" && !discard.includes(key)) next[key] = value;
      }
      setValues(next);
      return action(prev, formData);
    },
    null,
  );
  return { state, formAction, pending, values };
}
