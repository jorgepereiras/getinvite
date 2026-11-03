import type { Metadata } from "next";
import { EnvelopeIcon } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/link-button";
import { StatusPage } from "@/components/ui/status-page";

export const metadata: Metadata = {
  title: "Página no encontrada",
  robots: { index: false },
};

/**
 * 404 global. También se usa cuando un recurso no es accesible para el usuario,
 * para no revelar su existencia (design-system.md §9).
 */
export default function NotFound() {
  return (
    <StatusPage
      icon={<EnvelopeIcon size={28} />}
      title="No encontramos esta página"
      description="Puede que el enlace esté incompleto o que la página ya no exista. Si alguien te lo envió, pídele que lo revise."
      actions={
        <LinkButton href="/" variant="secondary">
          Ir al inicio
        </LinkButton>
      }
    />
  );
}
