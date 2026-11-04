import {
  MAX_ORIGINAL_PIXELS,
  MAX_VARIANT_BYTES,
  MEDIA_MIME,
  MEDIA_VARIANTS,
  type MediaFormat,
  validateOriginalImage,
} from "./image-file";

/**
 * Optimización en el navegador (solo cliente, sin dependencias): valida el
 * original con sus bytes reales, lo decodifica (respetando la orientación EXIF)
 * y genera las variantes 1600 px y 800 px. WebP si el navegador sabe codificarlo;
 * si no (Safari/iOS devuelve PNG), JPEG. La calidad baja por pasos hasta que
 * cada variante cabe en 2 MB. ADR-030.
 */

export class ImageFileError extends Error {}

export type OptimizedVariant = { side: (typeof MEDIA_VARIANTS)[number]; blob: Blob; width: number; height: number };

const HEAD_BYTES = 256 * 1024;
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5];

let webpSupport: Promise<boolean> | null = null;

function encode(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

/** El navegador devuelve PNG cuando no soporta el tipo pedido: se detecta por el tipo del resultado. */
export function canEncodeWebp(): Promise<boolean> {
  webpSupport ??= (async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const blob = await encode(canvas, "image/webp", 0.8);
    return blob?.type === "image/webp";
  })();
  return webpSupport;
}

export async function optimizeImage(file: File): Promise<{ format: MediaFormat; variants: OptimizedVariant[] }> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  const check = validateOriginalImage(file, head);
  if (!check.ok) throw new ImageFileError(check.message);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageFileError("No pudimos leer la foto. Puede estar dañada.");
  }

  try {
    if (bitmap.width * bitmap.height > MAX_ORIGINAL_PIXELS) {
      throw new ImageFileError("La foto tiene demasiada resolución (máximo 40 megapíxeles).");
    }
    const format: MediaFormat = (await canEncodeWebp()) ? "webp" : "jpeg";
    const mime = MEDIA_MIME[format];
    const variants: OptimizedVariant[] = [];

    for (const side of MEDIA_VARIANTS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new ImageFileError("Tu navegador no pudo procesar la foto.");
      if (format === "jpeg") {
        // JPEG no tiene transparencia: fondo blanco en lugar de negro.
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
      }
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, height);

      let blob: Blob | null = null;
      for (const quality of QUALITY_STEPS) {
        blob = await encode(canvas, mime, quality);
        if (!blob || blob.type !== mime) throw new ImageFileError("Tu navegador no pudo optimizar la foto.");
        if (blob.size <= MAX_VARIANT_BYTES) break;
      }
      if (!blob || blob.size > MAX_VARIANT_BYTES) throw new ImageFileError("La foto optimizada sigue superando 2 MB.");
      variants.push({ side, blob, width, height });
    }
    return { format, variants };
  } finally {
    bitmap.close();
  }
}
