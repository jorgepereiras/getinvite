/**
 * Contenido del QR del pase (MP+4, ADR-039). No es una URL: leerlo con la cámara
 * del celular no abre nada ni revela la invitación. Solo lleva el token del pase.
 */
const PREFIX = "getinvite-pase:";
const TOKEN = "[A-Za-z0-9_-]{24}";

export function passCode(token: string): string {
  return `${PREFIX}${token}`;
}

export type ScannedCode = { kind: "pass"; token: string } | { kind: "invitation" } | { kind: "unknown" };

export function parseScannedCode(text: string): ScannedCode {
  const value = text.trim();
  const pass = new RegExp(`^${PREFIX}(${TOKEN})$`).exec(value);
  if (pass) return { kind: "pass", token: pass[1]! };
  // QR de la invitación (personal o general), p. ej. el que va impreso.
  if (/^https?:\/\/[^/]+\/(i|e)\/[A-Za-z0-9_-]+\/?$/.test(value)) return { kind: "invitation" };
  return { kind: "unknown" };
}
