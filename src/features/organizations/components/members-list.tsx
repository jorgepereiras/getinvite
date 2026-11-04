import { Badge } from "@/components/ui/badge";
import { type OrganizationMemberDTO } from "../data/queries";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "../schemas";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Lista de miembros (lectura). La gestión de miembros llegará con las invitaciones (F-02). */
export function MembersList({ members }: { members: OrganizationMemberDTO[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {members.map((member) => (
        <li key={member.userId} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-body-sm font-semibold text-primary"
          >
            {initials(member.fullName)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold text-ink">
              {member.fullName}
              {member.isCurrentUser ? <span className="font-normal text-ink-muted"> (tú)</span> : null}
            </span>
            <span className="truncate text-body-sm text-ink-muted">{member.email}</span>
          </div>
          <Badge tone={member.role === "owner" ? "primary" : "neutral"} className="shrink-0">
            <span title={ROLE_DESCRIPTIONS[member.role]}>{ROLE_LABELS[member.role]}</span>
          </Badge>
        </li>
      ))}
    </ul>
  );
}
