import { type InvitationPayload } from "../schema/invitation";
import { type TemplateId } from "../registry";

/**
 * CONTENIDO DE DEMOSTRACIÓN — personas y lugares FICTICIOS.
 * Vive solo en código (nunca en Supabase) y se muestra con un aviso visible
 * de "ejemplo". No usar como datos de un evento real.
 */
export const DEMO_NOTICE = "Ejemplo con datos ficticios";

type DemoPayload = InvitationPayload & { event: { templateId: TemplateId } };

const section = (type: string, sortOrder: number, config: Record<string, unknown>) => ({
  id: `demo-${type}`,
  type,
  sortOrder,
  isVisible: true,
  schemaVersion: 1,
  config,
});

const romantic: DemoPayload = {
  schemaVersion: 1,
  event: {
    type: "wedding",
    slug: "demo-romantic",
    status: "published",
    timezone: "America/Mexico_City",
    startsAt: "2027-06-15T00:00:00Z",
    startsAtLocal: "2027-06-14T18:00:00",
    rsvpDeadline: "2027-05-16T05:59:00Z",
    rsvpDeadlineLocal: "2027-05-15T23:59:00",
    templateId: "romantic",
    theme: { schemaVersion: 1, paletteId: "blush" },
  },
  sections: [
    section("hero", 0, { title: "Ana & Diego", phrase: "Dos caminos que hoy se vuelven uno." }),
    section("intro", 1, { text: "Con la alegría de compartir este momento, te invitamos a celebrar nuestra boda." }),
    section("couple_or_host", 2, {
      items: [
        { role: "Padres de la novia", names: "Laura Méndez\nJorge Ríos" },
        { role: "Padres del novio", names: "Elena Castro\nMiguel Torres" },
      ],
    }),
    section("event_details", 3, { note: "La ceremonia comenzará puntualmente." }),
    section("countdown", 4, {}),
    section("story", 5, {
      text: "Nos conocimos en una tarde de lluvia, entre libros y café.",
      milestones: [
        { date: "2019", text: "Primer café juntos" },
        { date: "2023", text: "Primer viaje a la playa" },
        { date: "2026", text: "¡Dijo que sí!" },
      ],
    }),
    section("schedule", 6, {}),
    section("location", 7, {}),
    section("dress_code", 8, {
      code: "formal",
      description: "Te sugerimos tonos pastel.",
      suggestedColors: [
        { name: "Rosa palo", hex: "#E8C4C0" },
        { name: "Salvia", hex: "#A9B89E" },
      ],
      avoidColors: [{ name: "Blanco", hex: "#FFFFFF" }],
    }),
    section("lodging", 9, { intro: "Si vienes de fuera, estos hoteles quedan cerca." }),
    section("quote", 10, { text: "El amor no consiste en mirarse el uno al otro, sino en mirar juntos en la misma dirección.", author: "Antoine de Saint-Exupéry" }),
    section("gift_registry", 11, {
      intro: "Tu presencia es nuestro mejor regalo. Si deseas tener un detalle con nosotros:",
      envelopeText: "También habrá lluvia de sobres el día del evento.",
    }),
    section("social", 12, { text: "Sube tus fotos del día con nuestro hashtag.", hashtag: "AnaYDiego2027" }),
    section("rsvp", 13, {}),
    section("footer", 99, { closingMessage: "Gracias por ser parte de nuestra historia." }),
  ],
  locations: [
    { id: "demo-loc-1", name: "Parroquia del Jardín (ficticia)", kind: "ceremony", address: "Calle de las Flores 10, Ciudad de México", mapsUrl: null, wazeUrl: null, directions: null },
    { id: "demo-loc-2", name: "Hacienda Los Olivos (ficticia)", kind: "reception", address: "Camino Real 200, Ciudad de México", mapsUrl: null, wazeUrl: null, directions: "Estacionamiento junto a la entrada principal." },
  ],
  schedule: [
    { id: "demo-s-1", startsAtLocal: "2027-06-14T18:00:00", title: "Ceremonia religiosa", description: null, locationId: "demo-loc-1" },
    { id: "demo-s-2", startsAtLocal: "2027-06-14T20:00:00", title: "Recepción", description: "Cena y baile", locationId: "demo-loc-2" },
  ],
  people: [],
  lodgings: [
    { id: "demo-h-1", name: "Hotel Las Bugambilias (ficticio)", address: "Av. de los Fresnos 45, Ciudad de México", distanceNote: "A 10 minutos de la recepción", priceNote: "Desde $1,400 por noche", discountCode: "ANAYDIEGO" },
  ],
  giftRegistries: [],
  media: { cover: null, gallery: [] },
  rsvp: { openRsvpEnabled: false, maxAttendees: 1, askMessage: false },
};

const elegant: DemoPayload = {
  ...romantic,
  event: {
    ...romantic.event,
    slug: "demo-elegant",
    templateId: "elegant",
    theme: { schemaVersion: 1, paletteId: "night-gold" },
  },
  sections: [
    section("hero", 0, { title: "Valeria & Andrés", subtitle: "Unimos nuestras vidas" }),
    section("couple_or_host", 2, {
      title: "Con la bendición de",
      items: [
        { role: "Padres de la novia", names: "Sofía Herrera\nRicardo Luna" },
        { role: "Padres del novio", names: "Mónica Vega\nArturo Salas" },
        { role: "Padrinos", names: "Paula Ortiz\nDaniel Ortiz" },
      ],
    }),
    section("event_details", 3, {}),
    section("countdown", 4, { title: "Faltan" }),
    section("schedule", 6, {}),
    section("location", 7, {}),
    section("dress_code", 8, { code: "black_tie", description: "Etiqueta rigurosa. Caballeros de smoking." }),
    section("gift_registry", 10, { envelopeText: "Contaremos con lluvia de sobres." }),
    section("rsvp", 11, { intro: "Agradeceremos tu confirmación." }),
    section("footer", 99, { closingMessage: "Será un honor contar con tu presencia." }),
  ],
};

const celebration: DemoPayload = {
  ...romantic,
  event: {
    ...romantic.event,
    type: "xv",
    slug: "demo-celebration",
    templateId: "celebration",
    startsAt: "2027-09-21T01:00:00Z",
    startsAtLocal: "2027-09-20T19:00:00",
    rsvpDeadline: "2027-08-31T05:59:00Z",
    rsvpDeadlineLocal: "2027-08-30T23:59:00",
    theme: { schemaVersion: 1, paletteId: "fuchsia" },
  },
  sections: [
    section("hero", 0, { title: "Valentina", phrase: "Hay momentos que se viven una sola vez." }),
    section("intro", 1, { text: "Quiero que celebres conmigo este día tan especial." }),
    section("couple_or_host", 2, {
      items: [
        { role: "Mis papás", names: "Carmen Ruiz\nFernando Gil" },
        { role: "Mis padrinos", names: "Isabel Navarro\nHugo Navarro" },
      ],
    }),
    section("event_details", 3, {}),
    section("countdown", 4, {}),
    section("story", 5, { title: "Sobre mí", text: "Me encanta bailar, la música y pasar tiempo con mi familia." }),
    section("schedule", 6, {}),
    section("location", 7, {}),
    section("dress_code", 8, {
      code: "formal",
      avoidColors: [{ name: "Fucsia (reservado para la quinceañera)", hex: "#A8195F" }],
    }),
    section("important_people", 9, { title: "Mi corte de honor" }),
    section("rsvp", 11, {}),
    section("footer", 99, { closingMessage: "¡Te espero para celebrar!" }),
  ],
  people: [
    { id: "demo-p-1", name: "Camila", role: "Dama", phrase: "Mi mejor amiga desde kínder." },
    { id: "demo-p-2", name: "Renata", role: "Dama" },
    { id: "demo-p-3", name: "Emiliano", role: "Chambelán de honor" },
  ],
  schedule: [
    { id: "demo-s-1", startsAtLocal: "2027-09-20T18:00:00", title: "Misa de acción de gracias", description: null, locationId: "demo-loc-1" },
    { id: "demo-s-2", startsAtLocal: "2027-09-20T20:00:00", title: "Recepción", description: "Vals, cena y fiesta", locationId: "demo-loc-2" },
  ],
};

export const DEMO_INVITATIONS: Record<TemplateId, DemoPayload> = { romantic, elegant, celebration };
