import Link from "next/link";
import { type AuditEntry } from "../data";
import { adminDate, Table } from "./ui";

const ACTION_LABELS: Record<string, string> = {
  "write.insert": "Creó",
  "write.update": "Modificó",
  "write.delete": "Eliminó",
  "support.open": "Entró en modo soporte",
  "support.view": "Vio el panel (soporte)",
  "support.view_guests": "Vio la lista de invitados",
  "support.view_group": "Vio un grupo de invitados",
  "support.view_bank_accounts": "Vio datos bancarios (editor)",
  "support.export_guests": "Exportó invitados (CSV)",
  "support.view_responses": "Vio las confirmaciones",
  "admin.view_organization": "Vio el detalle de la organización",
  "admin.view_user": "Vio el detalle de un usuario",
  "admin.create_client": "Dio de alta un cliente",
  "admin.create_event": "Creó un evento para el cliente",
  "admin.reset_password": "Generó una contraseña temporal",
};

/** Bitácora de solo lectura (nadie puede editarla ni borrarla). */
export function AuditTable({ entries, showOrganization = true }: { entries: AuditEntry[]; showOrganization?: boolean }) {
  const head = ["Fecha", "Superadmin", "Acción", ...(showOrganization ? ["Organización"] : []), "Elemento"];
  return (
    <Table head={head} empty={entries.length === 0}>
      {entries.map((entry) => {
        const columns = Array.isArray(entry.details.columns) ? (entry.details.columns as unknown[]).map(String) : [];
        return (
          <tr key={entry.id}>
            <td className="px-3 py-2 whitespace-nowrap">{adminDate.format(new Date(entry.createdAt))}</td>
            <td className="px-3 py-2">{entry.actorEmail ?? "—"}</td>
            <td className="px-3 py-2">
              {ACTION_LABELS[entry.action] ?? entry.action}
              {columns.length ? <span className="block text-caption text-ink-muted">Campos: {columns.join(", ")}</span> : null}
            </td>
            {showOrganization ? (
              <td className="px-3 py-2">
                {entry.organizationId ? (
                  <Link href={`/admin/organizations/${entry.organizationId}`} className="text-primary underline-offset-4 hover:underline">
                    {entry.organizationName ?? "Organización eliminada"}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
            ) : null}
            <td className="px-3 py-2 text-caption text-ink-muted">
              {entry.entity ?? "—"}
              {entry.entityId ? <span className="block font-mono">{entry.entityId.slice(0, 8)}…</span> : null}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}
