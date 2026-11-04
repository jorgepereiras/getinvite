import { randomBytes } from "node:crypto";
import { adminClient, createTestUser, readTestEnv } from "../src/test/supabase-test-env";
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
    .insert({ event_id: data.id, name: "Grupo ajeno E2E", passes: 2, access_token: randomBytes(18).toString("base64url") } as never)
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
  });
}
