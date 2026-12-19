import "server-only";
import QRCode from "qrcode";

/**
 * QR en PNG (F-14, ADR-013). Codifica ÚNICAMENTE la URL recibida (RN-63):
 * nunca nombres, teléfonos ni otros datos. 1024 px con margen de silencio
 * (legible impreso y en pantalla), corrección de errores M.
 */
export function qrPng(text: string, width = 1024): Promise<Buffer> {
  return QRCode.toBuffer(text, { type: "png", width, margin: 4, errorCorrectionLevel: "M" });
}

/** Nombre de archivo seguro para la descarga. */
export function qrFileName(base: string): string {
  const slug = base
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `qr-${slug || "invitacion"}.png`;
}
