import { MEDIA_EXTENSION, type MediaFormat } from "./image-file";

/** Único bucket del MVP (público, inmutable). docs/database/storage.md */
export const MEDIA_BUCKET = "event-media";

/**
 * Archivos inmutables: se suben una sola vez y nunca se sobrescriben, así que
 * pueden almacenarse en caché un año (menos egress en el plan gratuito).
 */
export const MEDIA_CACHE_SECONDS = String(60 * 60 * 24 * 365);

/**
 * Rutas de las dos variantes de una imagen. Las políticas de Storage y el
 * trigger enforce_media_limits exigen exactamente este formato:
 * org/{org}/event/{event}/{media}-1600.{webp|jpg} y …-800.{webp|jpg}.
 */
export function mediaObjectPaths(organizationId: string, eventId: string, mediaId: string, format: MediaFormat) {
  const prefix = `org/${organizationId}/event/${eventId}/${mediaId}`;
  const ext = MEDIA_EXTENSION[format];
  return { large: `${prefix}-1600.${ext}`, small: `${prefix}-800.${ext}` };
}
