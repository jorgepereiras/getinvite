/**
 * Teléfono del grupo en E.164 (RN-39, S-01). Prefijo por defecto +52 (México):
 * - "55 1234 5678", "(55) 1234-5678" → +525512345678
 * - "52 55 1234 5678" → +525512345678
 * - "+1 415 555 0100" → +14155550100
 * Devuelve null si no es válido. Cadena vacía → undefined (sin teléfono).
 */
export const E164 = /^\+[1-9][0-9]{7,14}$/;

export function toE164(input: string | null | undefined): string | null | undefined {
  const raw = (input ?? "").trim();
  if (!raw) return undefined;
  if (!/^[+\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  let candidate: string;
  if (raw.startsWith("+")) candidate = `+${digits}`;
  else if (digits.length === 10) candidate = `+52${digits}`;
  else if (digits.length === 12 && digits.startsWith("52")) candidate = `+${digits}`;
  else return null;
  return E164.test(candidate) ? candidate : null;
}

/** Formato legible para México (+52 55 1234 5678); otros países sin agrupar. */
export function formatPhone(e164: string): string {
  const mx = /^\+52(\d{2})(\d{4})(\d{4})$/.exec(e164);
  return mx ? `+52 ${mx[1]} ${mx[2]} ${mx[3]}` : e164;
}
