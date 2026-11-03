import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SupabaseConfigError } from "@/lib/env";
import {
  checkSupabaseConnection,
  describeConnectionStatus,
} from "@/lib/supabase/health";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BrowserSessionStatus } from "./browser-session-status";
import { DiagnosticRow } from "./diagnostic-row";

export const metadata: Metadata = {
  title: "Diagnóstico de Supabase",
  robots: { index: false, follow: false },
};

/**
 * Herramienta de DESARROLLO (no existe en producción): verifica la conexión con
 * Supabase y la sesión vista desde el servidor y desde el navegador.
 * Documentada en docs/architecture/supabase-setup.md §6.
 */
export default function SupabaseDiagnosticsPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main id="contenido" className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-12 sm:px-6">
      <header className="flex flex-col gap-2">
        <Badge tone="warning" className="self-start">
          Solo desarrollo
        </Badge>
        <h1 className="font-display text-display-lg font-medium text-ink">
          Diagnóstico de Supabase
        </h1>
        <p className="text-ink-muted">
          Comprueba la configuración, la conexión y la sesión en servidor y navegador.
        </p>
      </header>

      <Suspense fallback={<DiagnosticSkeleton title="Servidor" />}>
        <ServerDiagnostics />
      </Suspense>

      <BrowserSessionStatus />
    </main>
  );
}

async function ServerDiagnostics() {
  const connection = await checkSupabaseConnection();
  const session = await readServerSession();

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-title font-semibold text-ink">Servidor</h2>
      <DiagnosticRow
        label="Conexión"
        ok={connection.status === "ok"}
        detail={describeConnectionStatus(connection)}
      />
      <DiagnosticRow label="Sesión (getClaims)" ok={session.ok} detail={session.detail} />
    </Card>
  );
}

async function readServerSession(): Promise<{ ok: boolean; detail: string }> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error) return { ok: false, detail: `Error al validar la sesión: ${error.message}` };
    const claims = data?.claims;
    if (!claims) return { ok: true, detail: "Sin sesión iniciada (esperado antes de la autenticación)." };
    return {
      ok: true,
      detail: `Sesión válida · usuario ${claims.sub}${claims.email ? ` · ${claims.email}` : ""}`,
    };
  } catch (error) {
    if (error instanceof SupabaseConfigError) {
      return { ok: false, detail: error.issues.join("; ") };
    }
    return {
      ok: false,
      detail: error instanceof Error ? error.message : "Error desconocido",
    };
  }
}

function DiagnosticSkeleton({ title }: { title: string }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-title font-semibold text-ink">{title}</h2>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-2/3" />
    </Card>
  );
}
