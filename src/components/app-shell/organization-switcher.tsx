import { switchOrganization } from "@/features/organizations/actions";
import { type OrganizationSummary } from "@/features/organizations/data/queries";
import { ROLE_LABELS } from "@/features/organizations/schemas";

/**
 * Selector de organización: solo aparece con 2 o más organizaciones
 * (information-architecture.md §3.1). Funciona sin JavaScript.
 */
export function OrganizationSwitcher({
  organizations,
  currentId,
  idSuffix,
}: {
  organizations: OrganizationSummary[];
  currentId: string;
  /** Evita ids duplicados cuando la navegación se renderiza dos veces (escritorio y móvil). */
  idSuffix: string;
}) {
  const selectId = `organization-switcher-${idSuffix}`;
  const current = organizations.find((org) => org.id === currentId);

  if (organizations.length < 2) {
    return (
      <div className="flex flex-col px-3">
        <span className="truncate font-semibold text-ink">{current?.name}</span>
        {current ? <span className="text-body-sm text-ink-muted">{ROLE_LABELS[current.role]}</span> : null}
      </div>
    );
  }

  return (
    <form action={switchOrganization} className="flex flex-col gap-2 px-3">
      <label htmlFor={selectId} className="text-label font-semibold tracking-[0.06em] text-ink-muted uppercase">
        Organización
      </label>
      <div className="flex gap-2">
        <select
          id={selectId}
          name="organizationId"
          defaultValue={currentId}
          className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2 text-body-sm text-ink"
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name} · {ROLE_LABELS[org.role]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-10 rounded-md border border-line-strong bg-surface px-3 text-body-sm font-semibold text-ink hover:bg-paper"
        >
          Ir
        </button>
      </div>
    </form>
  );
}
