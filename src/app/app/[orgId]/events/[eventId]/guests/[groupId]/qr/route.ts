import { type NextRequest } from "next/server";
import { z } from "zod";
import { getEventAccess } from "@/features/events/data/queries";
import { groupLink } from "@/features/guests/data";
import { notFoundResponse, qrResponse } from "@/features/sharing/qr-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * QR del enlace personal de un grupo (F-14). Solo miembros del evento; el
 * grupo se busca dentro del evento verificado (RLS lo repite). El QR codifica
 * únicamente la URL vigente: tras regenerar el enlace, el anterior deja de servir.
 */
export async function GET(request: NextRequest, context: RouteContext<"/app/[orgId]/events/[eventId]/guests/[groupId]/qr">) {
  const { orgId, eventId, groupId } = await context.params;
  if (!z.uuid().safeParse(groupId).success) return notFoundResponse();
  const access = await getEventAccess(orgId, eventId).catch(() => null);
  if (!access) return notFoundResponse();

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("guest_groups")
    .select("name, access_token")
    .eq("id", groupId)
    .eq("event_id", access.event.id)
    .maybeSingle();
  if (!data) return notFoundResponse();
  return qrResponse(groupLink(data.access_token), data.name, request.nextUrl.searchParams.get("download") === "1");
}
