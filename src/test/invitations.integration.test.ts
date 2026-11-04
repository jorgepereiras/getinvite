import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildInvitationModel } from "@/templates/schema/invitation";
import {
  adminClient,
  anonClient,
  createTestUser,
  deleteTestUsers,
  readTestEnv,
  signedInClient,
  type TestEnv,
  type TestUser,
} from "./supabase-test-env";

/**
 * Motor de invitaciones contra Supabase REAL: RPC pública (service_role),
 * vista previa (miembros) y JSON sin datos privados.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("motor de invitaciones (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let stranger: TestUser;
  let eventId: string;
  const slug = `invitacion-${RUN}`;

  beforeAll(async () => {
    owner = await createTestUser(env, "inv-owner");
    stranger = await createTestUser(env, "inv-otro");
    users.push(owner, stranger);
    const client = await signedInClient(env, owner);
    const { data, error } = await client
      .from("events")
      .insert({
        organization_id: owner.organizationId,
        type: "wedding",
        name: "NOMBRE-INTERNO-PRIVADO",
        slug,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
        description: "DESCRIPCION-PRIVADA",
      })
      .select("id")
      .single();
    if (error) throw error;
    eventId = data.id;
    await client.from("event_sections").update({ content: { title: "Ana & Diego" } }).eq("event_id", eventId).eq("type", "hero");
    await client
      .from("event_sections")
      .update({ content: { title: "x".repeat(500) } })
      .eq("event_id", eventId)
      .eq("type", "dress_code");
    await client.from("gift_bank_accounts").insert({ event_id: eventId, holder_name: "Titular", bank_name: "Banco", account_number: "99887766" });
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("el evento nuevo tiene 13 secciones: hero primero y footer último", async () => {
    const client = await signedInClient(env, owner);
    const { data } = await client.from("event_sections").select("type, sort_order, schema_version").eq("event_id", eventId).order("sort_order");
    expect(data).toHaveLength(13);
    expect(data?.[0]?.type).toBe("hero");
    expect(data?.at(-1)?.type).toBe("footer");
    expect(data?.every((row) => row.schema_version === 1)).toBe(true);
  });

  it("vista previa: el miembro la obtiene en borrador y el JSON no contiene datos privados", async () => {
    const client = await signedInClient(env, owner);
    const { data, error } = await client.rpc("get_invitation_preview", { p_event_id: eventId });
    expect(error).toBeNull();
    const text = JSON.stringify(data);
    expect(text).not.toContain("NOMBRE-INTERNO-PRIVADO");
    expect(text).not.toContain("DESCRIPCION-PRIVADA");
    expect(text).not.toContain("99887766");
    expect(text).not.toContain(owner.organizationId);
  });

  it("una sección guardada con configuración inválida se omite sin romper la invitación", async () => {
    const client = await signedInClient(env, owner);
    const { data } = await client.rpc("get_invitation_preview", { p_event_id: eventId });
    const model = buildInvitationModel(data);
    expect(model.sections.find((section) => section.type === "hero")).toBeDefined();
    expect(model.sections.some((section) => section.type === "dress_code")).toBe(false);
    expect(model.issues.some((issue) => issue.type === "dress_code")).toBe(true);
  });

  it("un usuario ajeno no obtiene la vista previa", async () => {
    const client = await signedInClient(env, stranger);
    const { error } = await client.rpc("get_invitation_preview", { p_event_id: eventId });
    expect(error?.message).toBe("NOT_FOUND");
  });

  it("anon y authenticated NO pueden llamar a la RPC pública (solo el servidor)", async () => {
    const anon = await anonClient(env).rpc("get_public_invitation", { p_slug: slug });
    const user = await (await signedInClient(env, owner)).rpc("get_public_invitation", { p_slug: slug });
    expect(anon.error).not.toBeNull();
    expect(user.error).not.toBeNull();
  });

  it("RPC pública: borrador → null; publicado → JSON; pausado → unavailable", async () => {
    const admin = adminClient(env);
    expect((await admin.rpc("get_public_invitation", { p_slug: slug })).data).toBeNull();

    const client = await signedInClient(env, owner);
    await client.from("events").update({ template_id: "romantic", rsvp_deadline_local: `${nextYear}-05-15T23:59` }).eq("id", eventId);
    await client.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle 123 abc" });
    await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const published = await client.from("events").update({ status: "published" }).eq("id", eventId);
    expect(published.error).toBeNull();

    const { data } = await admin.rpc("get_public_invitation", { p_slug: slug.toUpperCase() });
    const model = buildInvitationModel(data);
    expect(model.event.slug).toBe(slug);
    expect(model.locations).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain("NOMBRE-INTERNO-PRIVADO");

    await client.from("events").update({ status: "paused" }).eq("id", eventId);
    expect((await admin.rpc("get_public_invitation", { p_slug: slug })).data).toEqual({ unavailable: "paused" });
  });

  it("slug inexistente → null", async () => {
    const { data } = await adminClient(env).rpc("get_public_invitation", { p_slug: `no-existe-${RUN}` });
    expect(data).toBeNull();
  });
});
