"use client";

import { Button } from "@/components/ui/button";
import { AlertTriangleIcon, RefreshIcon } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { StatusPage } from "@/components/ui/status-page";
import { errorDigest } from "@/lib/errors/digest";

/** Errores no esperados dentro del panel (ADR-010). */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = errorDigest(error);
  return (
    <StatusPage
      icon={<AlertTriangleIcon size={28} />}
      title="No pudimos cargar tu panel"
      description={
        digest
          ? `Intenta de nuevo en un momento. Si el problema continúa, compártenos este código: ${digest}`
          : "Intenta de nuevo en un momento."
      }
      actions={
        <>
          <Button onClick={() => retry()}>
            <RefreshIcon />
            Reintentar
          </Button>
          <LinkButton href="/app" variant="secondary">
            Ir al panel
          </LinkButton>
        </>
      }
    />
  );
}
