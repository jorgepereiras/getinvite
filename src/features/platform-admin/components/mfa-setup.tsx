"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Spinner } from "@/components/ui/spinner";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type State =
  | { step: "loading" }
  | { step: "enroll"; factorId: string; qrCode: string; secret: string }
  | { step: "verify"; factorId: string }
  | { step: "error"; message: string };

/**
 * MFA TOTP del superadmin (ADR-032, SA-01). Con un factor verificado pide el
 * código; si no, inscribe uno nuevo (QR + clave manual). Al verificar, la sesión
 * pasa a `aal2` y la base concede el acceso de superadmin.
 */
export function MfaSetup() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createSupabaseBrowserClient();
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (listError) return setState({ step: "error", message: "No pudimos consultar tu verificación en dos pasos." });
      const verified = data.totp[0];
      if (verified) return setState({ step: "verify", factorId: verified.id });

      // Factores sin terminar de inscribir: se eliminan para empezar de nuevo.
      for (const factor of data.all.filter((item) => item.factor_type === "totp" && item.status === "unverified")) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }
      const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `getinvite ${new Date().toISOString().slice(0, 10)}` });
      if (cancelled) return;
      if (enrolled.error) return setState({ step: "error", message: "No pudimos iniciar la configuración. Recarga la página." });
      setState({ step: "enroll", factorId: enrolled.data.id, qrCode: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (state.step !== "enroll" && state.step !== "verify") return;
    if (!/^\d{6}$/.test(code)) return setError("Escribe los 6 dígitos de tu app autenticadora.");
    setPending(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: state.factorId, code });
    setPending(false);
    if (verifyError) {
      setCode("");
      return setError("Código incorrecto o vencido. Espera el siguiente e inténtalo de nuevo.");
    }
    router.replace("/admin");
    router.refresh();
  }

  if (state.step === "loading") {
    return (
      <p className="flex items-center gap-2 text-ink-muted">
        <Spinner /> Preparando la verificación…
      </p>
    );
  }
  if (state.step === "error") return <InlineAlert tone="danger" title={state.message} />;

  return (
    <form onSubmit={verify} noValidate className="flex flex-col gap-5">
      {state.step === "enroll" ? (
        <div className="flex flex-col gap-3">
          <p className="text-ink-muted">
            1. Abre tu app autenticadora (Google Authenticator, Microsoft Authenticator, 1Password…) y escanea este código.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR SVG en data URL generado por Supabase Auth */}
          <img src={state.qrCode} alt="Código QR para la app autenticadora" width={200} height={200} className="self-center rounded-md bg-white p-2" />
          <p className="text-body-sm text-ink-muted">
            ¿No puedes escanear? Escribe esta clave:{" "}
            <code className="break-all rounded-sm bg-surface-sunken px-1.5 py-0.5 font-mono text-ink" data-testid="totp-secret">
              {state.secret}
            </code>
          </p>
          <p className="text-ink-muted">2. Escribe el código de 6 dígitos que muestra la app.</p>
        </div>
      ) : (
        <p className="text-ink-muted">Escribe el código de 6 dígitos de tu app autenticadora.</p>
      )}

      {error ? <InlineAlert tone="danger" title={error} /> : null}
      <Field label="Código de verificación" required>
        {(control) => (
          <TextInput
            {...control}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            className="font-mono tracking-[0.3em] sm:w-48"
          />
        )}
      </Field>
      <Button type="submit" loading={pending} className="self-start">
        Verificar
      </Button>
    </form>
  );
}
