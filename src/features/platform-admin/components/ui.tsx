import { type ReactNode } from "react";

/** Piezas utilitarias del panel de plataforma. */

export function SearchForm({ action, query, placeholder }: { action: string; query: string; placeholder: string }) {
  return (
    <form action={action} method="get" role="search" className="flex gap-2">
      <label className="flex-1">
        <span className="sr-only">{placeholder}</span>
        <input
          type="search"
          name="q"
          defaultValue={query}
          maxLength={100}
          placeholder={placeholder}
          className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-body text-ink placeholder:text-ink-subtle"
        />
      </label>
      <button type="submit" className="h-11 rounded-md bg-primary px-4 font-semibold text-white">
        Buscar
      </button>
    </form>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-display-md font-semibold text-ink">{title}</h1>
      {subtitle ? <p className="text-body-sm text-ink-muted">{subtitle}</p> : null}
    </div>
  );
}

/** Tabla con desplazamiento horizontal en móvil. */
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="min-w-full text-left text-body-sm">
        <thead className="bg-surface-sunken text-ink-muted">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {empty ? (
            <tr>
              <td colSpan={head.length} className="px-3 py-6 text-center text-ink-muted">
                Sin resultados.
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

export const adminDate = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
