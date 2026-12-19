import Link from "next/link";

/** Aviso de modo soporte para las pantallas completas, que no heredan el menú (ADR-032, ADR-036). */
export function SupportBanner({ organizationName }: { organizationName: string }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-warning px-4 py-2 text-body-sm font-semibold text-white">
      <span>Modo soporte · estás viendo “{organizationName}”. Tus cambios quedan registrados.</span>
      <Link href="/admin/organizations" className="underline underline-offset-4">
        Volver a Administración
      </Link>
    </div>
  );
}
