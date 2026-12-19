/**
 * Enlaces y cuentas externas que escribe el organizador. Se reducen a un
 * identificador validado y la URL la arma la app: nunca se usa la dirección tal
 * como se pegó. Las funciones son idempotentes (se aplican también al leer).
 */

export type VideoProvider = "youtube" | "vimeo";
export type Video = {
  provider: VideoProvider;
  id: string;
  /** Video vertical (YouTube Shorts). */
  vertical: boolean;
  /** Clave de los videos de Vimeo "solo con enlace". */
  hash?: string;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const VIMEO_HASH = /^[0-9a-f]{6,20}$/i;

function parseHttpUrl(value: string): URL | null {
  const text = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return URL.canParse(text) ? new URL(text) : null;
}

/** Reconoce los enlaces que dan YouTube y Vimeo al compartir. */
export function parseVideoUrl(value: string): Video | null {
  const url = parseHttpUrl(value.trim());
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const path = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const kind = host === "youtu.be" ? "short-link" : path[0];
    const id =
      kind === "short-link" ? path[0] : kind === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live"].includes(kind ?? "") ? path[1] : null;
    return id && YOUTUBE_ID.test(id) ? { provider: "youtube", id, vertical: kind === "shorts" } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const index = path.findIndex((part) => VIMEO_ID.test(part));
    const id = path[index];
    if (!id) return null;
    const hash = url.searchParams.get("h") ?? path[index + 1];
    return { provider: "vimeo", id, vertical: false, ...(hash && VIMEO_HASH.test(hash) ? { hash } : {}) };
  }
  return null;
}

/** Forma única con la que se guarda. */
export function canonicalVideoUrl(video: Video): string {
  if (video.provider === "vimeo") return `https://vimeo.com/${video.id}${video.hash ? `/${video.hash}` : ""}`;
  return video.vertical ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`;
}

/** Reproductor sin cookies de seguimiento (dominios autorizados en la CSP: frame-src). */
export function videoEmbedUrl(video: Video): string {
  return video.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`
    : `https://player.vimeo.com/video/${video.id}?autoplay=1&dnt=1${video.hash ? `&h=${video.hash}` : ""}`;
}

const INSTAGRAM_USER = /^(?!.*\.\.)(?!\.)[a-z0-9._]{1,30}(?<!\.)$/;

/** "@Ana.y.Luis" o el enlace del perfil → "ana.y.luis". */
export function parseInstagramUser(value: string): string | null {
  let user = value.trim();
  if (/instagram\.com/i.test(user)) {
    const url = parseHttpUrl(user);
    if (!url || !/^(www\.)?instagram\.com$/i.test(url.hostname)) return null;
    const path = url.pathname.split("/").filter(Boolean);
    if (path.length !== 1) return null; // Publicaciones, historias, reels…
    user = path[0]!;
  }
  user = user.replace(/^@/, "").toLowerCase();
  return INSTAGRAM_USER.test(user) ? user : null;
}

/** "# Boda Ana y Luis" → "BodaAnayLuis" (sin el símbolo). */
export function parseHashtag(value: string): string | null {
  const tag = value.replace(/[#\s]/g, "");
  return /^[\p{L}\p{N}_]{2,60}$/u.test(tag) && /\p{L}/u.test(tag) ? tag : null;
}
