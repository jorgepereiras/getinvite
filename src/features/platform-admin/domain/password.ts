/**
 * Contraseña temporal para entregar al cliente (ADR-032): fácil de dictar o
 * copiar por WhatsApp, sin caracteres ambiguos (0/O, 1/l/I), con mayúsculas,
 * minúsculas y números. Formato: 4 bloques de 4 separados por guiones
 * (p. ej. "Kp7v-Rt3m-Wq9x-Hb4n"): ~85 bits de entropía. Se cambia al primer
 * inicio de sesión.
 */
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const ALL = UPPER + LOWER + DIGITS;

function randomIndex(max: number): number {
  // Muestreo por rechazo: sin sesgo de módulo.
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0]! < limit) return buffer[0]! % max;
  }
}

export function generateTemporaryPassword(): string {
  const chars = Array.from({ length: 16 }, () => ALL[randomIndex(ALL.length)]!);
  // Garantiza las tres clases en posiciones aleatorias distintas.
  const positions = new Set<number>();
  while (positions.size < 3) positions.add(randomIndex(chars.length));
  const [a, b, c] = [...positions];
  chars[a!] = UPPER[randomIndex(UPPER.length)]!;
  chars[b!] = LOWER[randomIndex(LOWER.length)]!;
  chars[c!] = DIGITS[randomIndex(DIGITS.length)]!;
  return [0, 4, 8, 12].map((start) => chars.slice(start, start + 4).join("")).join("-");
}
