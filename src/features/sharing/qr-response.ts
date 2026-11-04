import "server-only";
import { qrFileName, qrPng } from "./qr";

/**
 * Respuesta PNG del QR: privada y sin caché (el QR de un grupo lleva su enlace
 * con token). `?download=1` lo entrega como archivo.
 */
export async function qrResponse(url: string, fileBase: string, download: boolean): Promise<Response> {
  const png = await qrPng(url);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": download ? `attachment; filename="${qrFileName(fileBase)}"` : "inline",
    },
  });
}

export function notFoundResponse(): Response {
  return new Response("No encontrado", { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
