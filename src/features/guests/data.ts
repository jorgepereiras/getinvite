import "server-only";
import { type EventAccess, type EventDTO } from "@/features/events/data/queries";
import { groupWhatsAppUrl } from "@/features/sharing/share";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type ExportGroup } from "./domain/csv-export";
import { freePasses } from "./domain/labels";
import { type NamedRef } from "./domain/names";

/**
 * DAL de invitados (F-09). Siempre filtra por el evento ya verificado
 * (`EventAccess`: evento + organización del usuario); RLS lo garantiza de nuevo.
 * El evento admite como máximo 1000 pases, así que grupos e invitados caben en
 * una consulta (≤ 1000 filas) y la búsqueda/filtrado se hace al instante en el
 * cliente.
 */

export type RsvpStatus = "pending" | "attending" | "declined";
export type GroupRsvpState = "no_response" | "partial" | "responded";

export type GuestDTO = {
  id: string;
  groupId: string;
  fullName: string;
  kind: "named" | "companion";
  isChild: boolean;
  isPrimary: boolean;
  rsvpStatus: RsvpStatus;
  dietaryNotes: string | null;
  respondedAt: string | null;
  responseSource: "guest" | "organizer" | "open_rsvp" | null;
};

export type RsvpHistoryEntry = {
  id: string;
  createdAt: string;
  source: "guest" | "organizer" | "open_rsvp";
  attending: number;
  declined: number;
  message: string | null;
  submittedByEmail: string | null;
};

export type GroupListItem = {
  id: string;
  name: string;
  passes: number;
  label: string | null;
  phone: string | null;
  link: string;
  /** wa.me con el mensaje del evento ya personalizado (F-15). */
  whatsappUrl: string;
  rsvpState: GroupRsvpState;
  sentAt: string | null;
  firstOpenedAt: string | null;
  namedCount: number;
  attendingTotal: number;
  declined: number;
  pending: number;
  guests: GuestDTO[];
};

export type GroupDetail = GroupListItem & {
  history: RsvpHistoryEntry[];
  notes: string | null;
  source: "manual" | "csv_import" | "open_rsvp";
  tokenRotatedAt: string | null;
  openCount: number;
  lastOpenedAt: string | null;
};

export type GuestListData = {
  eventId: string;
  groups: GroupListItem[];
  totals: { groups: number; passes: number; named: number; attending: number; declined: number; pending: number };
  labels: string[];
};

/** Enlace personalizado del grupo (F-10). La página /i/{token} llega con RSVP. */
export function groupLink(token: string): string {
  return new URL(`/i/${token}`, publicEnv.siteUrl).toString();
}

const GUEST_COLUMNS =
  "id, group_id, full_name, kind, is_child, is_primary, rsvp_status, dietary_notes, responded_at, response_source, sort_order, created_at" as const;

type GuestRow = {
  id: string;
  group_id: string;
  full_name: string;
  kind: "named" | "companion";
  is_child: boolean;
  is_primary: boolean;
  rsvp_status: RsvpStatus;
  dietary_notes: string | null;
  responded_at: string | null;
  response_source: "guest" | "organizer" | "open_rsvp" | null;
};

function toGuest(row: GuestRow): GuestDTO {
  return {
    id: row.id,
    groupId: row.group_id,
    fullName: row.full_name,
    kind: row.kind,
    isChild: row.is_child,
    isPrimary: row.is_primary,
    rsvpStatus: row.rsvp_status,
    dietaryNotes: row.dietary_notes,
    respondedAt: row.responded_at,
    responseSource: row.response_source,
  };
}

async function loadEventGroups(event: EventDTO) {
  const eventId = event.id;
  const supabase = await createSupabaseServerClient();
  const [summary, tokens, guests] = await Promise.all([
    supabase
      .from("guest_group_summary")
      .select("id, name, passes, label, phone_e164, rsvp_state, sent_at, first_opened_at, named_count, attending_total, named_declined, named_pending")
      .eq("event_id", eventId)
      .order("name")
      .range(0, 999),
    supabase.from("guest_groups").select("id, access_token").eq("event_id", eventId).range(0, 999),
    supabase
      .from("guests")
      .select(GUEST_COLUMNS)
      .eq("event_id", eventId)
      .order("is_primary", { ascending: false })
      .order("sort_order")
      .order("created_at")
      .range(0, 1999),
  ]);
  if (summary.error) throw summary.error;
  if (tokens.error) throw tokens.error;
  if (guests.error) throw guests.error;

  const tokenById = new Map(tokens.data.map((row) => [row.id, row.access_token]));
  const guestsByGroup = new Map<string, GuestDTO[]>();
  for (const row of guests.data) {
    const guest = toGuest(row);
    guestsByGroup.set(guest.groupId, [...(guestsByGroup.get(guest.groupId) ?? []), guest]);
  }

  return summary.data.flatMap((row): GroupListItem[] => {
    const token = row.id ? tokenById.get(row.id) : undefined;
    if (!row.id || !token) return [];
    const link = groupLink(token);
    return [
      {
        id: row.id,
        name: row.name ?? "",
        passes: row.passes ?? 0,
        label: row.label,
        phone: row.phone_e164,
        link,
        whatsappUrl: groupWhatsAppUrl(event, { name: row.name ?? "", passes: row.passes ?? 0, phone: row.phone_e164, link }),
        rsvpState: (row.rsvp_state ?? "no_response") as GroupRsvpState,
        sentAt: row.sent_at,
        firstOpenedAt: row.first_opened_at,
        namedCount: row.named_count ?? 0,
        attendingTotal: row.attending_total ?? 0,
        declined: row.named_declined ?? 0,
        pending: row.named_pending ?? 0,
        guests: guestsByGroup.get(row.id) ?? [],
      },
    ];
  });
}

export async function getGuestList(access: EventAccess): Promise<GuestListData> {
  const groups = await loadEventGroups(access.event);
  const labels = [...new Set(groups.map((group) => group.label).filter((label): label is string => Boolean(label)))].sort(
    (a, b) => a.localeCompare(b, "es"),
  );
  return {
    eventId: access.event.id,
    groups,
    labels,
    totals: {
      groups: groups.length,
      passes: groups.reduce((sum, group) => sum + group.passes, 0),
      named: groups.reduce((sum, group) => sum + group.namedCount, 0),
      attending: groups.reduce((sum, group) => sum + group.attendingTotal, 0),
      declined: groups.reduce((sum, group) => sum + group.declined, 0),
      pending: groups.reduce((sum, group) => sum + group.pending, 0),
    },
  };
}

/** Detalle de un grupo del evento verificado, o null (otro evento/organización). */
export async function getGroupDetail(
  access: EventAccess,
  groupId: string,
): Promise<{ group: GroupDetail; otherGroups: { id: string; name: string; free: number }[]; eventGuests: NamedRef[]; passesUsed: number } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: row, error } = await supabase
    .from("guest_groups")
    .select("id, internal_notes, source, token_rotated_at, open_count, last_opened_at")
    .eq("id", groupId)
    .eq("event_id", access.event.id)
    .maybeSingle();
  if (error) throw error;
  if (!row) return null;

  const groups = await loadEventGroups(access.event);
  const base = groups.find((group) => group.id === row.id);
  if (!base) return null;
  const nameById = new Map(groups.map((group) => [group.id, group.name]));
  const { data: responses, error: historyError } = await supabase
    .from("rsvp_responses")
    .select("id, created_at, source, attending_count, declined_count, message, submitted_by")
    .eq("group_id", row.id)
    .eq("event_id", access.event.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (historyError) throw historyError;
  const actorIds = [...new Set(responses.map((entry) => entry.submitted_by).filter((id): id is string => Boolean(id)))];
  const actors = actorIds.length ? (await supabase.from("profiles").select("id, email").in("id", actorIds)).data ?? [] : [];
  const emailById = new Map(actors.map((actor) => [actor.id, actor.email]));

  return {
    group: {
      ...base,
      notes: row.internal_notes,
      source: row.source,
      tokenRotatedAt: row.token_rotated_at,
      openCount: row.open_count,
      lastOpenedAt: row.last_opened_at,
      history: responses.map((entry) => ({
        id: entry.id,
        createdAt: entry.created_at,
        source: entry.source,
        attending: entry.attending_count,
        declined: entry.declined_count,
        message: entry.message,
        submittedByEmail: entry.submitted_by ? (emailById.get(entry.submitted_by) ?? null) : null,
      })),
    },
    otherGroups: groups
      .filter((group) => group.id !== row.id)
      .map((group) => ({ id: group.id, name: group.name, free: freePasses(group) })),
    eventGuests: groups.flatMap((group) =>
      group.guests
        .filter((guest) => guest.kind === "named")
        .map((guest) => ({ id: guest.id, name: guest.fullName, groupId: guest.groupId, groupName: nameById.get(guest.groupId) ?? "" })),
    ),
    passesUsed: groups.reduce((sum, group) => sum + group.passes, 0),
  };
}

/** Datos para advertencias de la importación (nombres existentes y pases usados). */
export async function getImportContext(access: EventAccess) {
  const groups = await loadEventGroups(access.event);
  return {
    groupNames: groups.map((group) => group.name),
    guests: groups.flatMap((group) => group.guests.filter((guest) => guest.kind === "named").map((guest) => ({ name: guest.fullName, groupName: group.name }))),
    passesUsed: groups.reduce((sum, group) => sum + group.passes, 0),
  };
}

const MESSAGE_PAGE = 1000;

/**
 * Grupos del evento con su último mensaje de confirmación, para la exportación
 * CSV (S-13). El historial puede superar las 1000 filas de PostgREST, así que se
 * lee por páginas; solo interesan las respuestas con mensaje.
 */
export async function getGuestExport(access: EventAccess): Promise<ExportGroup[]> {
  const supabase = await createSupabaseServerClient();
  const groups = await loadEventGroups(access.event);

  const lastMessage = new Map<string, string>();
  for (let from = 0; ; from += MESSAGE_PAGE) {
    const { data, error } = await supabase
      .from("rsvp_responses")
      .select("group_id, message")
      .eq("event_id", access.event.id)
      .not("message", "is", null)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + MESSAGE_PAGE - 1);
    if (error) throw error;
    for (const row of data) {
      if (row.message && !lastMessage.has(row.group_id)) lastMessage.set(row.group_id, row.message);
    }
    if (data.length < MESSAGE_PAGE) break;
  }

  return groups.map((group) => ({
    name: group.name,
    label: group.label,
    phone: group.phone,
    passes: group.passes,
    sentAt: group.sentAt,
    firstOpenedAt: group.firstOpenedAt,
    lastMessage: lastMessage.get(group.id) ?? null,
    guests: group.guests,
  }));
}

export type GroupOption = { id: string; name: string; passes: number; free: number; namedNames: string[] };

/** Grupos del evento con sus lugares libres (vincular una confirmación abierta, S-15). */
export async function getGroupOptions(access: EventAccess): Promise<GroupOption[]> {
  const groups = await loadEventGroups(access.event);
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    passes: group.passes,
    free: freePasses(group),
    namedNames: group.guests.filter((guest) => guest.kind === "named").map((guest) => guest.fullName),
  }));
}
