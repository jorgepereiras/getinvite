"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SupabaseConfigError } from "@/lib/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { DiagnosticRow } from "./diagnostic-row";

type BrowserState =
  | { kind: "loading" }
  | { kind: "result"; ok: boolean; detail: string };

/** Lee la sesión con el cliente de navegador y escucha cambios de autenticación. */
export function BrowserSessionStatus() {
  const [state, setState] = useState<BrowserState>({ kind: "loading" });

  useEffect(() => {
    let supabase: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      supabase = createSupabaseBrowserClient();
    } catch (error) {
      const detail =
        error instanceof SupabaseConfigError
          ? error.issues.join("; ")
          : "No se pudo crear el cliente de navegador.";
      // Diferido para no actualizar el estado de forma síncrona dentro del efecto.
      queueMicrotask(() => setState({ kind: "result", ok: false, detail }));
      return;
    }

    let active = true;
    const readSession = async () => {
      const { data, error } = await supabase.auth.getClaims();
      if (!active) return;
      if (error) {
        setState({ kind: "result", ok: false, detail: `Error al validar la sesión: ${error.message}` });
        return;
      }
      const claims = data?.claims;
      setState({
        kind: "result",
        ok: true,
        detail: claims
          ? `Sesión válida · usuario ${claims.sub}${claims.email ? ` · ${claims.email}` : ""}`
          : "Sin sesión iniciada (esperado antes de la autenticación).",
      });
    };

    void readSession();
    const { data: subscription } = supabase.auth.onAuthStateChange(() => {
      void readSession();
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-title font-semibold text-ink">Navegador</h2>
      {state.kind === "loading" ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <DiagnosticRow label="Sesión (getClaims)" ok={state.ok} detail={state.detail} />
      )}
    </Card>
  );
}
