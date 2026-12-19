import { z } from "@/lib/validation";

/** Foto ya optimizada (dos variantes en Storage), tal como llega en el JSON de la invitación. */
export const invitationMedia = z.object({
  pathLarge: z.string(),
  pathSmall: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: z.string().nullable().optional(),
});
export type InvitationMedia = z.infer<typeof invitationMedia>;

/** Espacios de imagen de una sección (MP+1; CHECK de event_section_media). */
export const MEDIA_SLOTS = ["background", "photos"] as const;
export type MediaSlot = (typeof MEDIA_SLOTS)[number];

export const sectionMedia = z.object({
  background: z.array(invitationMedia).optional(),
  photos: z.array(invitationMedia).optional(),
});
export type SectionMedia = z.infer<typeof sectionMedia>;

/** Máximo de fotos por espacio; un espacio ausente no está disponible en esa plantilla. */
export type SectionMediaLimits = Partial<Record<MediaSlot, number>>;
