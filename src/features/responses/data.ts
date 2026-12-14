import "server-only";
import { type EventAccess } from "@/features/events/data/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type ResponseRow } from "./domain/activity";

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
