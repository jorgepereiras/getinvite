"use client";

import "./globals.css";
import { Button } from "@/components/ui/button";
import { AlertTriangleIcon, RefreshIcon } from "@/components/ui/icons";
import { StatusPage } from "@/components/ui/status-page";

/**
 * Último recurso cuando falla el propio layout raíz: reemplaza <html> y <body>,
 * por lo que no dispone de las fuentes del layout (se usan las de respaldo).
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-MX" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <StatusPage
          icon={<AlertTriangleIcon size={28} />}
          title="Algo salió mal"
          description="Tuvimos un problema al cargar la aplicación. Intenta de nuevo en un momento."
          actions={
            <Button onClick={() => retry()}>
              <RefreshIcon />
              Reintentar
            </Button>
          }
        />
      </body>
    </html>
  );
}
