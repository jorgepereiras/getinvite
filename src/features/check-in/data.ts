import "server-only";
import { type EventAccess } from "@/features/events/data/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type DoorGroup } from "./domain/door";

/**
 * Grupos para el registro de entrada (MP+4), todos o uno. El evento ya está
 * verificado; RLS lo repite. No incluye teléfonos, enlaces ni notas. Caben en una
 * consulta: un evento tiene como máximo 1000 pases.
 */
export async function getDoorGroups(access: EventAccess, groupId?: string): Promise<DoorGroup[]> {
  const eventId = access.event.id;
  const supabase = await createSupabaseServerClient();
  let groups = supabase.from("guest_group_summary").select("id, name, label, passes, attending_total, rsvp_state").eq("event_id", eventId);
  let guests = supabase.from("guests").select("group_id, full_name, is_child, rsvp_status").eq("event_id", eventId);
  let entries = supabase.from("check_ins").select("id, group_id, people, created_at").eq("event_id", eventId).is("voided_at", null);
  if (groupId) {
    groups = groups.eq("id", groupId);
    guests = guests.eq("group_id", groupId);
    entries = entries.eq("group_id", groupId);
  }
  const [groupRows, guestRows, entryRows] = await Promise.all([
    groups.order("name").range(0, 999),
    guests.order("is_primary", { ascending: false }).order("sort_order").order("created_at").range(0, 1999),
    entries.order("created_at").range(0, 999),
  ]);
  if (groupRows.error) throw groupRows.error;
  if (guestRows.error) throw guestRows.error;
  if (entryRows.error) throw entryRows.error;

  const byId = new Map<string, DoorGroup>();
  for (const row of groupRows.data) {
    if (!row.id) continue;
    byId.set(row.id, {
      id: row.id,
      name: row.name ?? "",
      label: row.label,
      passes: row.passes ?? 0,
      attending: row.attending_total ?? 0,
      responded: row.rsvp_state === "responded",
      people: [],
      names: [],
      entries: [],
    });
  }
  for (const row of guestRows.data) {
    const group = byId.get(row.group_id);
    group?.names.push(row.full_name);
    if (row.rsvp_status === "attending") group?.people.push({ name: row.full_name, isChild: row.is_child });
  }
  for (const row of entryRows.data) byId.get(row.group_id)?.entries.push({ id: row.id, people: row.people, at: row.created_at });
  return [...byId.values()];
}
