import "server-only";
import { type EventAccess } from "@/features/events/data/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type ResponseRow } from "./domain/activity";
import { type OpenRsvpSubmission } from "./domain/review";

/**
 * Historial de confirmaciones del evento verificado (P-14). RLS
 * (`rsvp_responses_select` → `can_read_event`) permite leerlo a todos los
 * miembros, viewer incluido. Se lee por páginas de 1000 (límite de PostgREST)
 * hasta un máximo prudente: un evento tiene ≤ 1000 grupos y cada uno suele
 * responder pocas veces.
 */
const PAGE = 1000;
const MAX_ROWS = 10_000;

export async function getResponseHistory(access: EventAccess): Promise<{ rows: ResponseRow[]; truncated: boolean }> {
  const supabase = await createSupabaseServerClient();
  const rows: ResponseRow[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from("rsvp_responses")
      .select("id, group_id, created_at, source, attending_count, declined_count, message, snapshot, guest_groups!inner(name, passes)")
      .eq("event_id", access.event.id)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data) {
      rows.push({
        id: row.id,
        groupId: row.group_id,
        groupName: row.guest_groups.name,
        passes: row.guest_groups.passes,
        createdAt: row.created_at,
        source: row.source,
        attending: row.attending_count,
        declined: row.declined_count,
        message: row.message,
        snapshot: row.snapshot,
      });
    }
    if (data.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

/**
 * Solicitudes de la confirmación abierta (P-14b): todas las pendientes (la base
 * limita a 300 por evento) y las 20 últimas revisadas.
 */
export async function getOpenRsvpSubmissions(
  access: EventAccess,
): Promise<{ pending: OpenRsvpSubmission[]; reviewed: OpenRsvpSubmission[] }> {
  const supabase = await createSupabaseServerClient();
  const columns =
    "id, full_name, attending, attendees, companion_names, phone_e164, message, status, created_at, reviewed_at, resulting_group_id" as const;
  const [pending, reviewed] = await Promise.all([
    supabase
      .from("open_rsvp_submissions")
      .select(columns)
      .eq("event_id", access.event.id)
      .eq("status", "pending_review")
      .order("created_at", { ascending: false })
      .range(0, 499),
    supabase
      .from("open_rsvp_submissions")
      .select(columns)
      .eq("event_id", access.event.id)
      .neq("status", "pending_review")
      .order("reviewed_at", { ascending: false })
      .limit(20),
  ]);
  if (pending.error) throw pending.error;
  if (reviewed.error) throw reviewed.error;
  const toSubmission = (row: (typeof pending.data)[number]): OpenRsvpSubmission => ({
    id: row.id,
    fullName: row.full_name,
    attending: row.attending,
    attendees: row.attendees,
    companionNames: row.companion_names,
    phone: row.phone_e164,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    resultingGroupId: row.resulting_group_id,
  });
  return { pending: pending.data.map(toSubmission), reviewed: reviewed.data.map(toSubmission) };
}
