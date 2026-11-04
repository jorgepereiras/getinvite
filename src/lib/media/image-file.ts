/**
 * Validación real de archivos de imagen (firma y dimensiones leídas de los
 * bytes, no del nombre ni del tipo declarado). Código puro: lo usan el
 * navegador (antes de optimizar) y el servidor (al registrar). ADR-030.
 */

/** Variantes que se guardan por imagen (lado mayor, px). */
export const MEDIA_VARIANTS = [1600, 800] as const;
/** Límite por archivo en Storage (igual a file_size_limit del bucket). */
export const MAX_VARIANT_BYTES = 2 * 1024 * 1024;
/** Límite del archivo original antes de optimizar. */
export const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024;
/** Evita decodificar imágenes enormes (≈ 40 MP) en el navegador. */
export const MAX_ORIGINAL_PIXELS = 40_000_000;

export type ImageKind = "jpeg" | "png" | "webp";
/** Formato guardado en Storage: WebP o, sin codificador WebP (Safari), JPEG. */
export type MediaFormat = "webp" | "jpeg";

export const MEDIA_MIME: Record<MediaFormat, string> = { webp: "image/webp", jpeg: "image/jpeg" };
export const MEDIA_EXTENSION: Record<MediaFormat, string> = { webp: "webp", jpeg: "jpg" };

const ORIGINALS: Record<ImageKind, { mime: string; extensions: string[] }> = {
  jpeg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"] },
  png: { mime: "image/png", extensions: ["png"] },
  webp: { mime: "image/webp", extensions: ["webp"] },
};
export const ACCEPTED_ORIGINAL_TYPES = Object.values(ORIGINALS).map((item) => item.mime);
export const ACCEPTED_ORIGINAL_EXTENSIONS = Object.values(ORIGINALS).flatMap((item) => item.extensions.map((ext) => `.${ext}`));

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  bytes.length < start + length ? "" : String.fromCharCode(...bytes.subarray(start, start + length));
const u16be = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const u16le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u24le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
const u32le = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16)) + b[i + 3]! * 0x1000000;
const u32be = (b: Uint8Array, i: number) => b[i]! * 0x1000000 + ((b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!);

/** Tipo según la firma (magic bytes). */
export function sniffImageType(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && u32be(bytes, 0) === 0x89504e47 && u32be(bytes, 4) === 0x0d0a1a0a) return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
  return null;
}

type Size = { width: number; height: number };

function webpSize(b: Uint8Array): Size | null {
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 " && b.length >= 30 && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  if (chunk === "VP8L" && b.length >= 25 && b[20] === 0x2f) {
    const bits = u32le(b, 21);
    return { width: (bits & 0x3fff) + 1, height: Math.floor(bits / 0x4000) % 0x4000 + 1 };
  }
  if (chunk === "VP8X" && b.length >= 30) {
    return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  }
  return null;
}

function pngSize(b: Uint8Array): Size | null {
  if (b.length < 24 || ascii(b, 12, 4) !== "IHDR") return null;
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

/** Recorre los segmentos JPEG hasta el marcador SOF (Start Of Frame). */
function jpegSize(b: Uint8Array): Size | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    if (marker === 0xd9 || marker === 0xda) return null;
    i += 2 + u16be(b, i + 2);
  }
  return null;
}

/** Firma + dimensiones leídas de la cabecera; null si no es una imagen admitida. */
export function readImageInfo(bytes: Uint8Array): ({ kind: ImageKind } & Size) | null {
  const kind = sniffImageType(bytes);
  if (!kind) return null;
  const size = kind === "webp" ? webpSize(bytes) : kind === "png" ? pngSize(bytes) : jpegSize(bytes);
  if (!size || size.width < 1 || size.height < 1) return null;
  return { kind, ...size };
}

/** Extensión en minúsculas, sin punto ("" si no tiene). */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * Valida el archivo original elegido por el usuario: extensión, tipo declarado,
 * firma real (deben coincidir), tamaño y megapíxeles (si la cabecera los trae).
 * `head` = primeros bytes del archivo (≥ 64 KB recomendado).
 */
export function validateOriginalImage(
  file: { name: string; type: string; size: number },
  head: Uint8Array,
): { ok: true; kind: ImageKind } | { ok: false; message: string } {
  const unsupported = { ok: false as const, message: "Usa una foto JPG, PNG o WebP." };
  if (file.size === 0) return { ok: false, message: "El archivo está vacío." };
  if (file.size > MAX_ORIGINAL_BYTES) return { ok: false, message: "La foto supera 20 MB." };
  const info = readImageInfo(head);
  const kind = info?.kind ?? sniffImageType(head);
  if (!kind) return unsupported;
  const expected = ORIGINALS[kind];
  if (!expected.extensions.includes(fileExtension(file.name))) return unsupported;
  if (file.type && file.type !== expected.mime) return unsupported;
  if (info && info.width * info.height > MAX_ORIGINAL_PIXELS) {
    return { ok: false, message: "La foto tiene demasiada resolución (máximo 40 megapíxeles)." };
  }
  return { ok: true, kind };
}

/**
 * Verificación en servidor de una variante subida: formato esperado, tamaño
 * y lado mayor. Devuelve las dimensiones reales.
 */
export function verifyVariant(bytes: Uint8Array, format: MediaFormat, maxSide: number): Size | null {
  if (bytes.length === 0 || bytes.length > MAX_VARIANT_BYTES) return null;
  const info = readImageInfo(bytes);
  if (!info || info.kind !== format) return null;
  if (format === "webp" && u32le(bytes, 4) + 8 !== bytes.length) return null; // RIFF íntegro
  if (Math.max(info.width, info.height) > maxSide) return null;
  return { width: info.width, height: info.height };
}

/** Las dos variantes deben ser la misma imagen escalada (misma proporción). */
export function sameAspect(large: Size, small: Size): boolean {
  const scale = Math.max(small.width, small.height) / Math.max(large.width, large.height);
  return Math.abs(small.width - large.width * scale) <= 1 && Math.abs(small.height - large.height * scale) <= 1;
}
