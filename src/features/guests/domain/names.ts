/**
 * Política de nombres duplicados (docs/architecture/guests.md §3):
 * - Se comparan sin mayúsculas, acentos ni espacios extra
 *   ("José  PÉREZ" = "jose perez"). Misma regla que
 *   private.normalize_person_name en la base.
 * - Mismo nombre en el MISMO grupo → bloqueado (la base lo impide).
 * - Mismo nombre en OTRO grupo del evento → permitido (homónimos), con aviso.
 * - Nombres de grupo repetidos → permitidos, con aviso.
 */

/** Limpia para guardar: recorta y colapsa espacios (conserva mayúsculas y acentos). */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/** Clave de comparación. */
export function nameKey(name: string): string {
  return cleanName(name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export type NamedRef = { id: string; name: string; groupId: string; groupName: string };

/**
 * Homónimos en otros grupos para cada nombre dado.
 * `candidates`: nombres a revisar (con su grupo); `existing`: todos los del evento.
 */
export function findHomonyms(
  candidates: { name: string; groupId: string | null }[],
  existing: NamedRef[],
): Map<string, NamedRef[]> {
  const byKey = new Map<string, NamedRef[]>();
  for (const ref of existing) {
    const key = nameKey(ref.name);
    byKey.set(key, [...(byKey.get(key) ?? []), ref]);
  }
  const result = new Map<string, NamedRef[]>();
  for (const candidate of candidates) {
    const matches = (byKey.get(nameKey(candidate.name)) ?? []).filter((ref) => ref.groupId !== candidate.groupId);
    if (matches.length) result.set(cleanName(candidate.name), matches);
  }
  return result;
}

/** Primer nombre repetido (según nameKey) dentro de una lista, o null. */
export function firstDuplicate(names: string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    const key = nameKey(name);
    if (seen.has(key)) return cleanName(name);
    seen.add(key);
  }
  return null;
}
