/** Reglas del slug público (RN-12): a-z, 0-9 y guiones; 3 a 60 caracteres. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

/** Convierte un texto en un slug válido ("Boda Mariana & Luis" → "boda-mariana-luis"). */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** Alternativas cuando el slug está ocupado. */
export function slugSuggestions(base: string, year?: number): string[] {
  const root = slugify(base).slice(0, 50) || "mi-evento";
  const suffixes = [year ? String(year) : undefined, "invitacion", "celebracion", "2"].filter(
    (value): value is string => Boolean(value),
  );
  return suffixes.map((suffix) => `${root}-${suffix}`).filter((slug) => SLUG_PATTERN.test(slug));
}
