import "server-only";
import { type EventAccess } from "@/features/events/data/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Dashboard del evento (F-16, RN-69, RN-70). Se calcula en la base (vista
 * `event_stats`, security_invoker → respeta RLS) con la sesión del miembro;
 * sin tiempo real (S-16): se recalcula en cada carga.
 */
export type EventDashboard = {
  groups: number;
  passes: number;
  attending: number;
  declined: number;
  pending: number;
  unusedPasses: number;
  childrenAttending: number;
  byState: { noResponse: number; partial: number; responded: number };
  sent: number;
  opened: number;
  responseRate: number;
  openRsvpPending: number;
  /** Personas que ya entraron al evento (MP+4). */
  entered: number;
  byLabel: { label: string; passes: number; attending: number }[];
  recent: { id: string; groupId: string; groupName: string; createdAt: string; source: "guest" | "organizer" | "open_rsvp"; attending: number; declined: number; message: string | null }[];
};

export async function getEventDashboard(access: EventAccess): Promise<EventDashboard> {
  const supabase = await createSupabaseServerClient();
  const eventId = access.event.id;
  const [stats, summary, recent, checkIns] = await Promise.all([
    supabase.from("event_stats").select("*").eq("event_id", eventId).maybeSingle(),
    supabase.from("guest_group_summary").select("label, passes, attending_total").eq("event_id", eventId).range(0, 999),
    supabase
      .from("rsvp_responses")
      .select("id, group_id, created_at, source, attending_count, declined_count, message, guest_groups!inner(name)")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("check_ins").select("people").eq("event_id", eventId).is("voided_at", null).range(0, 999),
  ]);
  if (stats.error) throw stats.error;
  if (summary.error) throw summary.error;
  if (recent.error) throw recent.error;
  if (checkIns.error) throw checkIns.error;

  const s = stats.data;
  const n = (value: number | null | undefined) => Number(value ?? 0);
  const groups = n(s?.groups_total);
  const labels = new Map<string, { passes: number; attending: number }>();
  for (const row of summary.data) {
    const label = row.label ?? "Sin etiqueta";
    const current = labels.get(label) ?? { passes: 0, attending: 0 };
    labels.set(label, { passes: current.passes + n(row.passes), attending: current.attending + n(row.attending_total) });
  }

  return {
    groups,
    passes: n(s?.passes_total),
    attending: n(s?.people_attending),
    declined: n(s?.people_declined),
    pending: n(s?.people_pending),
    unusedPasses: n(s?.unused_passes),
    childrenAttending: n(s?.children_attending),
    byState: { noResponse: n(s?.groups_no_response), partial: n(s?.groups_partial), responded: n(s?.groups_responded) },
    sent: n(s?.groups_sent),
    opened: n(s?.groups_opened),
    responseRate: groups ? Math.round((n(s?.groups_responded) / groups) * 100) : 0,
    openRsvpPending: n(s?.open_rsvp_pending),
    entered: checkIns.data.reduce((sum, row) => sum + row.people, 0),
    byLabel: [...labels.entries()].map(([label, value]) => ({ label, ...value })).sort((a, b) => b.passes - a.passes),
    recent: recent.data.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      groupName: row.guest_groups.name,
      createdAt: row.created_at,
      source: row.source,
      attending: row.attending_count,
      declined: row.declined_count,
      message: row.message,
    })),
  };
}
