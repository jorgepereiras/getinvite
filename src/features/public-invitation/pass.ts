import "server-only";
import { passCode } from "@/features/check-in/domain/pass";
import { qrPng } from "@/features/sharing/qr";

/** QR del pase como imagen incrustada: no hay una dirección que se pueda compartir ni adivinar. */
export async function passQrDataUrl(token: string): Promise<string> {
  return `data:image/png;base64,${(await qrPng(passCode(token), 512)).toString("base64")}`;
}
