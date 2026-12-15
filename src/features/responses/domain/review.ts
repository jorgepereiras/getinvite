import { nameKey } from "@/features/guests/domain/names";

/**
 * Revisión de la confirmación abierta (P-14b, S-15). Código puro: sugiere
 * grupos existentes cuando la persona parece ser alguien ya invitado.
 */

export type OpenRsvpSubmission = {
  id: string;
  fullName: string;
  attending: boolean;
  attendees: number;
  companionNames: string[];
  phone: string | null;
  message: string | null;
  status: "pending_review" | "approved" | "rejected";
  createdAt: string;
  reviewedAt: string | null;
  resultingGroupId: string | null;
};

export type SimilarMatch = { groupId: string; groupName: string; personName: string };

const tokens = (name: string) =>
  nameKey(name)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Dos nombres "se parecen" si son iguales sin acentos ni mayúsculas, o si
 * comparten el primer nombre y la inicial del último apellido
 * ("Carlos M." ~ "Carlos Méndez"). Un solo nombre de pila no basta.
 */
export function namesLookAlike(a: string, b: string): boolean {
  if (nameKey(a) === nameKey(b)) return true;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length < 2 || tb.length < 2) return false;
  return ta[0] === tb[0] && ta.at(-1)![0] === tb.at(-1)![0];
}

/** Grupos cuyo nombre o alguno de sus invitados se parece a quien respondió. */
export function findSimilarGroups(
  fullName: string,
  groups: readonly { id: string; name: string; namedNames: string[] }[],
): SimilarMatch[] {
  const matches: SimilarMatch[] = [];
  for (const group of groups) {
    const person = group.namedNames.find((name) => namesLookAlike(fullName, name));
    if (person) matches.push({ groupId: group.id, groupName: group.name, personName: person });
    else if (namesLookAlike(fullName, group.name)) matches.push({ groupId: group.id, groupName: group.name, personName: group.name });
  }
  return matches.slice(0, 5);
}
