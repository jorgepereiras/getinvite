import "server-only";
import { type EventAccess, requireEventAccess, type LocationKind, toLocationKind } from "@/features/events/data/queries";
import { getSupabasePublicConfig } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type MediaSlot } from "@/templates/schema/media";
import { type SectionType } from "@/templates/schema/sections";

/**
 * Datos del editor (owner/editor; un viewer recibe 404).
 * Incluye secciones ocultas (el editor las gestiona) y la base de la vista previa.
 */

export type EditorSection = {
  id: string;
  type: SectionType;
  isVisible: boolean;
  sortOrder: number;
  schemaVersion: number;
  config: unknown;
  /** Ids de fotos por espacio, en orden (MP+1). */
  mediaIds: Partial<Record<MediaSlot, string[]>>;
};

export type EditorMedia = {
  id: string;
  pathLarge: string;
  pathSmall: string;
  width: number;
  height: number;
  bytes: number;
  alt: string | null;
  galleryPosition: number | null;
};

export type EditorData = {
  access: EventAccess;
  version: number;
  theme: unknown;
  sections: EditorSection[];
  /** JSON de la vista previa (get_invitation_preview): base de la vista previa en vivo. */
  previewPayload: unknown;
  media: EditorMedia[];
  coverMediaId: string | null;
  schedule: { id: string; startsAtLocal: string; title: string; description: string | null; locationId: string | null }[];
  giftRegistries: { id: string; name: string; url: string }[];
  bankAccounts: { id: string; holderName: string; bankName: string; clabe: string | null; accountNumber: string | null; notes: string | null }[];
  locations: { id: string; name: string; address: string; mapsUrl: string | null; wazeUrl: string | null; directions: string | null; kind: LocationKind | null; mediaId: string | null; sortOrder: number }[];
  people: { id: string; name: string; role: string | null; phrase: string | null; mediaId: string | null }[];
  lodgings: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    bookingUrl: string | null;
    discountCode: string | null;
    priceNote: string | null;
    distanceNote: string | null;
  }[];
  publication: { publishedAt: string | null; hasUnpublishedChanges: boolean };
  mediaBaseUrl: string;
  storageQuotaBytes: number;
};

export async function getEditorData(organizationId: string, eventId: string): Promise<EditorData> {
  const access = await requireEventAccess(organizationId, eventId, ["owner", "editor"]);
  const supabase = await createSupabaseServerClient();
  const id = access.event.id;

  const [event, sections, sectionMedia, preview, media, schedule, registries, accounts, locations, publication, people, lodgings] = await Promise.all([
    supabase.from("events").select("version, theme, cover_media_id").eq("id", id).single(),
    supabase.from("event_sections").select("id, type, is_visible, sort_order, schema_version, content").eq("event_id", id).order("sort_order"),
    supabase.from("event_section_media").select("section_id, media_id, slot").eq("event_id", id).order("position"),
    supabase.rpc("get_invitation_preview", { p_event_id: id }),
    supabase.from("event_media").select("id, path_large, path_small, width, height, bytes, alt_text, gallery_position").eq("event_id", id).order("created_at"),
    supabase.from("event_schedule_items").select("id, starts_at_local, title, description, location_id").eq("event_id", id).order("starts_at_local"),
    supabase.from("gift_registries").select("id, name, url").eq("event_id", id).order("sort_order").order("created_at"),
    supabase.from("gift_bank_accounts").select("id, holder_name, bank_name, clabe, account_number, notes").eq("event_id", id).order("sort_order").order("created_at"),
    supabase.from("event_locations").select("id, name, address, maps_url, waze_url, directions, kind, media_id, sort_order").eq("event_id", id).order("sort_order").order("created_at"),
    supabase.rpc("get_publication_state", { p_event_id: id }),
    supabase.from("event_people").select("id, name, role, phrase, media_id").eq("event_id", id).order("sort_order").order("created_at"),
    supabase
      .from("event_lodgings")
      .select("id, name, address, phone, booking_url, discount_code, price_note, distance_note")
      .eq("event_id", id)
      .order("sort_order")
      .order("created_at"),
  ]);
  for (const result of [event, sections, sectionMedia, preview, media, schedule, registries, accounts, locations, publication, people, lodgings]) {
    if (result.error) throw result.error;
  }

  const mediaIdsOf = (sectionId: string, slot: MediaSlot) =>
    sectionMedia.data!.filter((row) => row.section_id === sectionId && row.slot === slot).map((row) => row.media_id);

  const pub = (publication.data ?? {}) as { publishedAt?: string | null; hasUnpublishedChanges?: boolean };
  return {
    access,
    version: event.data!.version,
    theme: event.data!.theme,
    coverMediaId: event.data!.cover_media_id,
    sections: sections.data!.map((row) => ({
      id: row.id,
      type: row.type,
      isVisible: row.is_visible,
      sortOrder: row.sort_order,
      schemaVersion: row.schema_version,
      config: row.content,
      mediaIds: { background: mediaIdsOf(row.id, "background"), photos: mediaIdsOf(row.id, "photos") },
    })),
    previewPayload: preview.data,
    media: media.data!.map((row) => ({
      id: row.id,
      pathLarge: row.path_large,
      pathSmall: row.path_small,
      width: row.width,
      height: row.height,
      bytes: row.bytes,
      alt: row.alt_text,
      galleryPosition: row.gallery_position,
    })),
    schedule: schedule.data!.map((row) => ({
      id: row.id,
      startsAtLocal: row.starts_at_local,
      title: row.title,
      description: row.description,
      locationId: row.location_id,
    })),
    giftRegistries: registries.data!,
    bankAccounts: accounts.data!.map((row) => ({
      id: row.id,
      holderName: row.holder_name,
      bankName: row.bank_name,
      clabe: row.clabe,
      accountNumber: row.account_number,
      notes: row.notes,
    })),
    locations: locations.data!.map((row) => ({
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
    people: people.data!.map((row) => ({ id: row.id, name: row.name, role: row.role, phrase: row.phrase, mediaId: row.media_id })),
    lodgings: lodgings.data!.map((row) => ({
      id: row.id,
      name: row.name,
      address: row.address,
      phone: row.phone,
      bookingUrl: row.booking_url,
      discountCode: row.discount_code,
      priceNote: row.price_note,
      distanceNote: row.distance_note,
    })),
    publication: { publishedAt: pub.publishedAt ?? null, hasUnpublishedChanges: Boolean(pub.hasUnpublishedChanges) },
    mediaBaseUrl: new URL("/storage/v1/object/public/event-media/", getSupabasePublicConfig().url).toString(),
    storageQuotaBytes: 62_914_560,
  };
}
