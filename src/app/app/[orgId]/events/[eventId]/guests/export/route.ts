import { nowInZone } from "@/features/events/domain/datetime";
import { getEventAccess } from "@/features/events/data/queries";
import { getGuestExport } from "@/features/guests/data";
import { buildGuestExportCsv, exportFileName } from "@/features/guests/domain/csv-export";
import { hasRole } from "@/features/organizations/data/queries";
import { notFoundResponse } from "@/features/sharing/qr-response";
import { logPlatformAccess } from "@/lib/auth/platform";

/**
 * Exportación CSV de invitados y confirmaciones (S-13). Solo owner y editor,
 * también con el evento archivado (es una lectura). Sin sesión, sin pertenencia
 * o con otro rol → 404, igual que el resto de rutas del evento; RLS repite la
 * verificación en cada consulta.
 */
export async function GET(_request: Request, context: RouteContext<"/app/[orgId]/events/[eventId]/guests/export">) {
  const { orgId, eventId } = await context.params;
  const access = await getEventAccess(orgId, eventId).catch(() => null);
  if (!access || !hasRole(access.organization, ["owner", "editor"])) return notFoundResponse();

  if (access.organization.supportMode) {
    await logPlatformAccess("support.export_guests", { organizationId: access.organization.id, entity: "events", entityId: access.event.id });
  }

  const groups = await getGuestExport(access);
  const csv = buildGuestExportCsv(groups, access.event.timezone);
  const today = nowInZone(access.event.timezone).slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(access.event.name, today)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
