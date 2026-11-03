/**
 * Extrae el identificador (`digest`) que Next.js asigna a los errores de
 * Server Components, para correlacionar lo que ve el usuario con los logs.
 */
export function errorDigest(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const { digest } = error;
    return typeof digest === "string" && digest.length > 0 ? digest : undefined;
  }
  return undefined;
}
