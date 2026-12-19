import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  getOrganizationAccess,
  hasRole,
  type OrganizationAccess,
} from "@/features/organizations/data/queries";
import { type OrgRole } from "@/features/organizations/schemas";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type EventStatus, type EventTypeId } from "../domain/status";
import { eventIdSchema } from "../schemas";

/**
 * DAL de eventos. Reglas:
 * - El evento se busca SIEMPRE junto con su organización: `id = eventId AND
 *   organization_id = <organización verificada>`. Un id de otra organización
 *   no se encuentra (y RLS tampoco lo devolvería).
 * - DTOs mínimos hacia la UI.
 */

const EVENT_COLUMNS =
  "id, organization_id, type, name, slug, status, timezone, starts_at_local, starts_at, rsvp_deadline_local, rsvp_deadline, rsvp_ask_message, rsvp_ask_dietary, open_rsvp_enabled, open_rsvp_max_attendees, whatsapp_template, template_id, description, published_at, archived_at, version, created_at" as const;

export type EventDTO = {
  id: string;
  organizationId: string;
  type: EventTypeId;
  name: string;
  slug: string;
  status: EventStatus;
  timezone: string;
  startsAtLocal: string;
  startsAt: string;
  rsvpDeadlineLocal: string | null;
  rsvpDeadline: string | null;
  rsvpAskMessage: boolean;
  rsvpAskDietary: boolean;
  openRsvpEnabled: boolean;
  openRsvpMaxAttendees: number;
  whatsappTemplate: string | null;
  templateId: string | null;
  description: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  version: number;
  createdAt: string;
};

export type LocationKind = "ceremony" | "reception";
export const toLocationKind = (value: string | null): LocationKind | null =>
  value === "ceremony" || value === "reception" ? value : null;

export type EventLocationDTO = {
  id: string;
  name: string;
  address: string;
  mapsUrl: string | null;
  wazeUrl: string | null;
  directions: string | null;
  kind: LocationKind | null;
  mediaId: string | null;
  sortOrder: number;
};

export type EventDetailDTO = EventDTO & {
  locations: EventLocationDTO[];
  enablement: { isEnabled: boolean; enabledUntil: string | null; active: boolean };
  rsvpSectionVisible: boolean;
};

export type EventAccess = { organization: OrganizationAccess; event: EventDTO };

type EventRow = {
  id: string;
  organization_id: string;
  type: EventTypeId;
  name: string;
  slug: string;
  status: EventStatus;
  timezone: string;
  starts_at_local: string;
  starts_at: string;
  rsvp_deadline_local: string | null;
  rsvp_deadline: string | null;
  rsvp_ask_message: boolean;
  rsvp_ask_dietary: boolean;
  open_rsvp_enabled: boolean;
  open_rsvp_max_attendees: number;
  whatsapp_template: string | null;
  template_id: string | null;
  description: string | null;
  published_at: string | null;
  archived_at: string | null;
  version: number;
  created_at: string;
};

function toEventDTO(row: EventRow): EventDTO {
  return {
    id: row.id,
    organizationId: row.organization_id,
    type: row.type,
    name: row.name,
    slug: row.slug,
    status: row.status,
    timezone: row.timezone,
    startsAtLocal: row.starts_at_local,
    startsAt: row.starts_at,
    rsvpDeadlineLocal: row.rsvp_deadline_local,
    rsvpDeadline: row.rsvp_deadline,
    rsvpAskMessage: row.rsvp_ask_message,
    rsvpAskDietary: row.rsvp_ask_dietary,
    openRsvpEnabled: row.open_rsvp_enabled,
    openRsvpMaxAttendees: row.open_rsvp_max_attendees,
    whatsappTemplate: row.whatsapp_template,
    templateId: row.template_id,
    description: row.description,
    publishedAt: row.published_at,
    archivedAt: row.archived_at,
    version: row.version,
    createdAt: row.created_at,
  };
}

/** Eventos de la organización (no eliminados): próximos primero, archivados al final. */
export async function listOrganizationEvents(organizationId: string): Promise<EventDTO[]> {
  const access = await getOrganizationAccess(organizationId);
  if (!access) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("organization_id", access.id)
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return data.map(toEventDTO);
}

/**
 * Evento + organización verificados, o `null`. Para Server Actions.
 * `roles` restringe por rol en la organización.
 */
export const getEventAccess = cache(
  async (organizationId: string, eventId: string): Promise<EventAccess | null> => {
    const parsedEventId = eventIdSchema.safeParse(eventId);
    if (!parsedEventId.success) return null;
    const organization = await getOrganizationAccess(organizationId);
    if (!organization) return null;

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("id", parsedEventId.data)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { organization, event: toEventDTO(data) };
  },
);

export function canEditEvent(access: EventAccess): boolean {
  return hasRole(access.organization, ["owner", "editor"]) && access.event.status !== "archived";
}

/** Para páginas: exige sesión, pertenencia y (opcional) rol; si no, 404. */
export async function requireEventAccess(
  organizationId: string,
  eventId: string,
  roles?: readonly OrgRole[],
): Promise<EventAccess> {
  await requireUser(`/app/${organizationId}/events/${eventId}`);
  const access = await getEventAccess(organizationId, eventId);
  if (!access || (roles && !hasRole(access.organization, roles))) notFound();
  return access;
}

/** Detalle para la vista general y los ajustes. */
export async function getEventDetail(access: EventAccess): Promise<EventDetailDTO> {
  const supabase = await createSupabaseServerClient();
  const eventId = access.event.id;
  const [locations, enablement, rsvpSection] = await Promise.all([
    supabase
      .from("event_locations")
      .select("id, name, address, maps_url, waze_url, directions, kind, media_id, sort_order")
      .eq("event_id", eventId)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("event_enablements")
      .select("is_enabled, enabled_until")
      .eq("event_id", eventId)
      .maybeSingle(),
    supabase
      .from("event_sections")
      .select("is_visible")
      .eq("event_id", eventId)
      .eq("type", "rsvp")
      .maybeSingle(),
  ]);
  if (locations.error) throw locations.error;
  if (enablement.error) throw enablement.error;
  if (rsvpSection.error) throw rsvpSection.error;

  const enabledUntil = enablement.data?.enabled_until ?? null;
  const isEnabled = enablement.data?.is_enabled ?? false;
  return {
    ...access.event,
    locations: locations.data.map((row) => ({
      id: row.id,
      name: row.name,
      address: row.address,
      mapsUrl: row.maps_url,
      wazeUrl: row.waze_url,
      directions: row.directions,
      kind: toLocationKind(row.kind),
      mediaId: row.media_id,
      sortOrder: row.sort_order,
    })),
    enablement: {
      isEnabled,
      enabledUntil,
      active: isEnabled && (!enabledUntil || new Date(enabledUntil) > new Date()),
    },
    rsvpSectionVisible: rsvpSection.data?.is_visible ?? true,
  };
}
