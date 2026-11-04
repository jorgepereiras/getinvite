import { type NextRequest } from "next/server";
import { getEventAccess } from "@/features/events/data/queries";
import { notFoundResponse, qrResponse } from "@/features/sharing/qr-response";
import { publicEnv } from "@/lib/env";

/** QR del enlace público del evento (/e/{slug}, F-14). Solo miembros. */
export async function GET(request: NextRequest, context: RouteContext<"/app/[orgId]/events/[eventId]/qr">) {
  const { orgId, eventId } = await context.params;
  const access = await getEventAccess(orgId, eventId).catch(() => null);
  if (!access) return notFoundResponse();
  const url = new URL(`/e/${access.event.slug}`, publicEnv.siteUrl).toString();
  return qrResponse(url, access.event.name, request.nextUrl.searchParams.get("download") === "1");
}
