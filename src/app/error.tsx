"use client";

import { Button } from "@/components/ui/button";
import { AlertTriangleIcon, RefreshIcon } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { StatusPage } from "@/components/ui/status-page";
import { errorDigest } from "@/lib/errors/digest";

/**
 * Límite de errores no esperados del segmento raíz (ADR-010).
 * El detalle técnico se registra en el servidor (src/instrumentation.ts);
 * al usuario solo se muestra un mensaje genérico y el identificador del error.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = errorDigest(error);

  return (
    <StatusPage
      icon={<AlertTriangleIcon size={28} />}
      title="Algo salió mal"
      description={
        digest
          ? `No pudimos cargar esta página. Intenta de nuevo en un momento. (Código: ${digest})`
          : "No pudimos cargar esta página. Intenta de nuevo en un momento."
      }
      actions={
        <>
          <Button onClick={() => retry()}>
            <RefreshIcon />
            Reintentar
          </Button>
          <LinkButton href="/" variant="secondary">
            Ir al inicio
          </LinkButton>
        </>
      }
    />
  );
}
