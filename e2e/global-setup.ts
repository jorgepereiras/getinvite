import { randomBytes } from "node:crypto";
import { adminClient, createTestUser, freshSignedInClient, readTestEnv } from "../src/test/supabase-test-env";
import { loadEnvLocal, saveUsers } from "./fixtures";

export default async function globalSetup() {
  loadEnvLocal();
  const config = readTestEnv();
  if ("skip" in config) throw new Error(`E2E requiere configuración: ${config.skip}`);

  const owner = await createTestUser(config.env, "e2e-owner", { organizationName: "Boda E2E" });
  const other = await createTestUser(config.env, "e2e-otro");
  const planner = await createTestUser(config.env, "e2e-planner", { organizationName: "Planner E2E" });
  // Superadmin (ADR-032): activa la verificación en dos pasos durante la prueba.
  const superadmin = await createTestUser(config.env, "e2e-admin", { organizationName: "Equipo getinvite E2E" });

  // Evento de otra organización, creado con la API administrativa (solo pruebas).
  const { data, error } = await adminClient(config.env)
    .from("events")
    .insert({
      organization_id: other.organizationId,
      type: "xv",
      name: "Evento ajeno E2E",
      slug: `ajeno-${other.id.slice(0, 8)}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${new Date().getFullYear() + 1}-09-20T19:00`,
    })
    .select("id")
    .single();
  if (error) throw error;

  // Evento publicado de `other`: plantilla, contenido, ubicación, fecha límite, habilitación.
  const admin = adminClient(config.env);
  const year = new Date().getFullYear() + 1;
  const publishedSlug = `publicada-${other.id.slice(0, 8)}`;
  const published = await admin
    .from("events")
    .insert({
      organization_id: other.organizationId,
      type: "wedding",
      name: "Interno E2E",
      slug: publishedSlug,
      timezone: "America/Mexico_City",
      starts_at_local: `${year}-06-14T18:00`,
      rsvp_deadline_local: `${year}-05-15T23:59`,
      template_id: "elegant",
    })
    .select("id")
    .single();
  if (published.error) throw published.error;
  const publishedId = published.data.id;
  await admin.from("event_sections").update({ content: { title: "Lucía & Tomás", subtitle: "Unimos nuestras vidas" } }).eq("event_id", publishedId).eq("type", "hero");
  await admin.from("event_locations").insert({ event_id: publishedId, name: "Jardín de pruebas", address: "Calle Ficticia 123", maps_url: "https://maps.app.goo.gl/e2e" });
  await admin.from("event_schedule_items").insert({ event_id: publishedId, starts_at_local: `${year}-06-14T18:00`, title: "Ceremonia" });
  await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", publishedId);
  const publish = await admin.from("events").update({ status: "published" }).eq("id", publishedId);
  if (publish.error) throw publish.error;

  // Borrador del planner para la vista previa.
  const draft = await admin
    .from("events")
    .insert({
      organization_id: planner.organizationId,
      type: "xv",
      name: "XV vista previa E2E",
      slug: `xv-preview-${planner.id.slice(0, 8)}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${year}-09-20T19:00`,
      template_id: "celebration",
    })
    .select("id")
    .single();
  if (draft.error) throw draft.error;
  await admin.from("event_sections").update({ content: { title: "Mariana" } }).eq("event_id", draft.data.id).eq("type", "hero");

  // Evento del planner para el editor: con ubicación, fecha límite y habilitación (aún borrador).
  const editorSlug = `editor-${planner.id.slice(0, 8)}`;
  const editorEvent = await admin
    .from("events")
    .insert({
      organization_id: planner.organizationId,
      type: "xv",
      name: "XV editor E2E",
      slug: editorSlug,
      timezone: "America/Mexico_City",
      starts_at_local: `${year}-09-20T19:00`,
      rsvp_deadline_local: `${year}-08-30T23:59`,
      template_id: "celebration",
    })
    .select("id")
    .single();
  if (editorEvent.error) throw editorEvent.error;
  await admin.from("event_locations").insert({ event_id: editorEvent.data.id, name: "Salón de pruebas", address: "Calle Ficticia 456" });
  await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", editorEvent.data.id);

  // Evento del planner para la gestión de invitados + un grupo en el evento de `other` (aislamiento).
  const guestsEvent = await admin
    .from("events")
    .insert({
      organization_id: planner.organizationId,
      type: "wedding",
      name: "Boda invitados E2E",
      slug: `invitados-${planner.id.slice(0, 8)}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${year}-10-10T18:00`,
    })
    .select("id")
    .single();
  if (guestsEvent.error) throw guestsEvent.error;
  // service_role no ejecuta private.generate_token (DEFAULT): el token se genera aquí.
  const otherGroup = await admin
    .from("guest_groups")
    .insert({ event_id: data.id, name: "Grupo ajeno E2E", passes: 2, access_token: randomBytes(18).toString("base64url"), pass_token: randomBytes(18).toString("base64url") } as never)
    .select("id")
    .single();
  if (otherGroup.error) throw otherGroup.error;

  // Eventos del flujo de eventos (uno por proyecto: el flujo archiva el suyo). ADR-032:
  // los crea el equipo (superadmin); aquí, con la clave secreta.
  const flowEvents: Record<string, string> = {};
  for (const project of ["escritorio", "movil"]) {
    const flow = await admin
      .from("events")
      .insert({
        organization_id: planner.organizationId,
        type: "wedding",
        name: `Boda E2E ${project}`,
        slug: `boda-e2e-${project}-${planner.id.slice(0, 8)}`,
        timezone: "America/Mexico_City",
        starts_at_local: `${year}-06-14T18:00`,
        template_id: "romantic",
        description: "Nota solo para el equipo",
      })
      .select("id")
      .single();
    if (flow.error) throw flow.error;
    flowEvents[project] = flow.data.id;
  }

  // Evento PUBLICADO del planner para la confirmación de asistencia (F-11).
  const rsvpEvent = await admin
    .from("events")
    .insert({
      organization_id: planner.organizationId,
      type: "wedding",
      name: "Boda RSVP E2E",
      slug: `rsvp-${planner.id.slice(0, 8)}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${year}-11-20T18:00`,
      rsvp_deadline_local: `${year}-10-31T23:59`,
      template_id: "romantic",
      rsvp_ask_message: true,
      rsvp_ask_dietary: true,
    })
    .select("id")
    .single();
  if (rsvpEvent.error) throw rsvpEvent.error;
  const rsvpEventId = rsvpEvent.data.id;
  await admin.from("event_locations").insert({ event_id: rsvpEventId, name: "Jardín E2E", address: "Calle de Pruebas 123" });
  await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", rsvpEventId);
  await admin.from("event_sections").update({ is_visible: true }).eq("event_id", rsvpEventId).eq("type", "gift_registry");
  // Con la sesión del planner (el CHECK de CLABE usa una función que service_role no ejecuta).
  const plannerClient = await freshSignedInClient(config.env, planner);
  const bank = await plannerClient.from("gift_bank_accounts").insert({ event_id: rsvpEventId, holder_name: "Titular E2E", bank_name: "Banco E2E", account_number: "12345678" });
  if (bank.error) throw bank.error;
  const rsvpGroups: Record<string, { id: string; token: string }> = {};
  for (const [key, name, passes] of [
    ["familia", "Familia Confirmación", 3],
    ["sola", "Ana Sola E2E", 1],
    ["movil", "Familia Móvil E2E", 2],
    ["ajena", "Grupo Ajeno RSVP", 2],
    ["compartir", "Familia Compartir E2E", 2],
    ["entrada", "Familia Entrada E2E", 3],
  ] as const) {
    const token = randomBytes(18).toString("base64url");
    const phone = key === "compartir" ? "+525512345678" : null;
    const created = await admin.from("guest_groups").insert({ event_id: rsvpEventId, name, passes, access_token: token, pass_token: randomBytes(18).toString("base64url"), phone_e164: phone } as never).select("id").single();
    if (created.error) throw created.error;
    rsvpGroups[key] = { id: created.data.id, token };
  }
  const rsvpGuests = await admin.from("guests").insert([
    { group_id: rsvpGroups.familia!.id, event_id: rsvpEventId, full_name: "Roberto Confirma", sort_order: 0 },
    { group_id: rsvpGroups.familia!.id, event_id: rsvpEventId, full_name: "Lucía Confirma", sort_order: 1 },
    { group_id: rsvpGroups.sola!.id, event_id: rsvpEventId, full_name: "Ana Sola E2E", sort_order: 0 },
    { group_id: rsvpGroups.movil!.id, event_id: rsvpEventId, full_name: "Mario Móvil", sort_order: 0 },
    { group_id: rsvpGroups.ajena!.id, event_id: rsvpEventId, full_name: "Persona Ajena RSVP", sort_order: 0 },
    { group_id: rsvpGroups.entrada!.id, event_id: rsvpEventId, full_name: "Elena Entrada", sort_order: 0 },
    { group_id: rsvpGroups.entrada!.id, event_id: rsvpEventId, full_name: "Emilio Entrada", sort_order: 1 },
  ]);
  if (rsvpGuests.error) throw rsvpGuests.error;
  // Publicar (el trigger toma la instantánea pública).
  const rsvpPublished = await admin.from("events").update({ status: "published" }).eq("id", rsvpEventId);
  if (rsvpPublished.error) throw rsvpPublished.error;

  const grant = await admin.from("platform_operators").insert({ user_id: superadmin.id, note: "E2E" });
  if (grant.error) throw grant.error;

  saveUsers({
    superadmin,
    owner,
    other,
    planner,
    otherEventId: data.id,
    publishedSlug,
    plannerDraftId: draft.data.id,
    editorEventId: editorEvent.data.id,
    editorSlug,
    guestsEventId: guestsEvent.data.id,
    otherGroupId: otherGroup.data.id,
    flowEvents,
    rsvpEventId,
    rsvpGroups,
  });
}
