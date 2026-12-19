import { z } from "@/lib/validation";
import { defaultTemplateFor, getTemplate, sectionMediaLimits, type EventType, type TemplateManifest } from "../registry";
import { invitationMedia as media, sectionMedia, type SectionMedia } from "./media";
import {
  isSectionType,
  type ParsedSection,
  parseSectionConfig,
  type SectionIssue,
  type SectionType,
} from "./sections";
import { type ResolvedTheme, resolveTheme } from "./theme";

/**
 * Contrato del JSON que produce `private.invitation_payload` (migración 0012)
 * y el contenido de demostración. Las secciones se validan UNA POR UNA:
 * una sección inválida se omite y se registra, sin romper la invitación.
 */

const sectionRow = z.object({
  id: z.string(),
  type: z.string(),
  sortOrder: z.number().int(),
  isVisible: z.boolean().default(true),
  schemaVersion: z.number().int().default(1),
  config: z.unknown(),
  media: z.unknown().optional(),
});

export const invitationPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  event: z.object({
    type: z.enum(["wedding", "xv"]),
    slug: z.string(),
    status: z.enum(["draft", "published", "paused", "archived"]),
    timezone: z.string(),
    startsAt: z.string(),
    startsAtLocal: z.string(),
    rsvpDeadline: z.string().nullable(),
    rsvpDeadlineLocal: z.string().nullable(),
    templateId: z.string().nullable(),
    theme: z.unknown(),
  }),
  sections: z.array(z.unknown()),
  locations: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        address: z.string(),
        mapsUrl: z.string().nullable(),
        wazeUrl: z.string().nullable(),
        directions: z.string().nullable(),
        kind: z.enum(["ceremony", "reception"]).nullish(),
        photo: media.nullish(),
      }),
    )
    .default([]),
  people: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        role: z.string().nullish(),
        phrase: z.string().nullish(),
        photo: media.nullish(),
      }),
    )
    .default([]),
  lodgings: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        address: z.string().nullish(),
        phone: z.string().nullish(),
        bookingUrl: z.string().nullish(),
        discountCode: z.string().nullish(),
        priceNote: z.string().nullish(),
        distanceNote: z.string().nullish(),
      }),
    )
    .default([]),
  schedule: z
    .array(
      z.object({
        id: z.string(),
        startsAtLocal: z.string(),
        title: z.string(),
        description: z.string().nullable(),
        locationId: z.string().nullable(),
      }),
    )
    .default([]),
  giftRegistries: z.array(z.object({ id: z.string(), name: z.string(), url: z.string() })).default([]),
  media: z.object({ cover: media.nullable(), gallery: z.array(media) }).default({ cover: null, gallery: [] }),
  // Configuración vigente de la confirmación abierta (get_public_invitation la lee en vivo).
  rsvp: z
    .object({ openRsvpEnabled: z.boolean(), maxAttendees: z.number().int(), askMessage: z.boolean().default(false) })
    .default({ openRsvpEnabled: false, maxAttendees: 1, askMessage: false }),
});
export type InvitationPayload = z.infer<typeof invitationPayloadSchema>;

/** Solo enlaces https en dominios permitidos (defensa adicional a los CHECK de la base). */
const MAPS_URL = /^https:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/;
const WAZE_URL = /^https:\/\/((www|ul)\.)?waze\.com\//;
const HTTPS_URL = /^https:\/\/[^\s<>"']+$/;

export type InvitationModel = {
  event: InvitationPayload["event"] & { type: EventType };
  template: TemplateManifest;
  theme: ResolvedTheme;
  sections: ParsedSection[];
  locations: InvitationPayload["locations"];
  people: InvitationPayload["people"];
  lodgings: InvitationPayload["lodgings"];
  schedule: InvitationPayload["schedule"];
  giftRegistries: InvitationPayload["giftRegistries"];
  media: InvitationPayload["media"];
  rsvp: InvitationPayload["rsvp"];
  /** Problemas detectados (se registran; no se muestran al invitado). */
  issues: SectionIssue[];
};

/**
 * Convierte el JSON en un modelo listo para renderizar.
 * Lanza solo si la ESTRUCTURA general es inválida (sin evento no hay invitación);
 * cualquier problema en una sección, tema o enlace se degrada con elegancia.
 */
export function buildInvitationModel(raw: unknown): InvitationModel {
  const payload = invitationPayloadSchema.parse(raw);
  const issues: SectionIssue[] = [];

  const template = getTemplate(payload.event.templateId) ?? defaultTemplateFor(payload.event.type);
  if (payload.event.templateId && template.id !== payload.event.templateId) {
    issues.push({ sectionId: "-", type: "template", reason: `plantilla desconocida: ${payload.event.templateId}` });
  }
  const theme = resolveTheme(template, payload.event.theme);
  for (const reason of theme.issues) issues.push({ sectionId: "-", type: "theme", reason });

  const seen = new Set<string>();
  const sections: ParsedSection[] = [];
  for (const rawSection of payload.sections) {
    const row = sectionRow.safeParse(rawSection);
    if (!row.success) {
      issues.push({ sectionId: "?", type: "?", reason: "estructura de sección inválida" });
      continue;
    }
    const { id, type, sortOrder, isVisible, schemaVersion, config } = row.data;
    if (!isVisible) continue;
    if (!isSectionType(type)) {
      issues.push({ sectionId: id, type, reason: "tipo de sección desconocido" });
      continue;
    }
    if (seen.has(type)) {
      issues.push({ sectionId: id, type, reason: "sección duplicada" });
      continue;
    }
    const parsed = parseSectionConfig(type, schemaVersion, config);
    if (!parsed.ok) {
      issues.push({ sectionId: id, type, reason: parsed.reason });
      continue;
    }
    seen.add(type);
    // Fotos inválidas: la sección se muestra sin ellas.
    const photos = sectionMedia.safeParse(row.data.media ?? {});
    if (!photos.success) issues.push({ sectionId: id, type, reason: "fotos de la sección inválidas" });
    sections.push({
      id,
      type,
      sortOrder,
      schemaVersion: parsed.version,
      config: parsed.config,
      media: photos.success ? limitMedia(template, type, photos.data) : {},
    } as ParsedSection);
  }

  // Portada primero y cierre al final, sin importar el orden recibido.
  sections.sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder);

  return {
    event: payload.event,
    template,
    theme,
    sections,
    locations: payload.locations.map((location) => ({
      ...location,
      mapsUrl: location.mapsUrl && MAPS_URL.test(location.mapsUrl) ? location.mapsUrl : null,
      wazeUrl: location.wazeUrl && WAZE_URL.test(location.wazeUrl) ? location.wazeUrl : null,
    })),
    people: payload.people,
    lodgings: payload.lodgings.map((hotel) => ({
      ...hotel,
      bookingUrl: hotel.bookingUrl && HTTPS_URL.test(hotel.bookingUrl) ? hotel.bookingUrl : null,
    })),
    schedule: payload.schedule,
    giftRegistries: payload.giftRegistries.filter((registry) => HTTPS_URL.test(registry.url)),
    media: payload.media,
    rsvp: payload.rsvp,
    issues,
  };
}

/** Aplica los límites de la plantilla (al cambiar de diseño pueden sobrar fotos: no se borran). */
function limitMedia(template: TemplateManifest, type: SectionType, value: SectionMedia): SectionMedia {
  const limits = sectionMediaLimits(template, type);
  return {
    background: value.background?.slice(0, limits.background ?? 0),
    photos: value.photos?.slice(0, limits.photos ?? 0),
  };
}

function rank(section: ParsedSection): number {
  if (section.type === "hero") return -1;
  if (section.type === "footer") return 1;
  return 0;
}
