"use client";

import { type InputHTMLAttributes, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { TextInput } from "./field";

/** Campo de contraseña con botón accesible para mostrar u ocultar el texto. */
export function PasswordInput({
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <TextInput
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pr-24", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-pressed={visible}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm px-3 py-1.5 text-body-sm font-semibold text-primary hover:bg-primary-soft"
      >
        {visible ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
}
