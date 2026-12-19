import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestEvent, createTestUser, deleteTestUsers, readTestEnv, signedInClient, type TestEnv, type TestUser } from "./supabase-test-env";

/** Recordatorios y avisos de cambio (migración 0024) contra Supabase REAL. */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("mensajes por WhatsApp (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser, editor: TestUser, viewer: TestUser, stranger: TestUser;
  const slug = `mensajes-${RUN}`;
  let eventId: string, groupId: string;

  const as = (user: TestUser) => signedInClient(env, user);
  const mark = async (user: TestUser, kind: string, done = true) =>
    (await (await as(user)).rpc("mark_group_message", { p_group_id: groupId, p_kind: kind, p_done: done })).error?.message;
  const notice = async (user: TestUser, text: string | null, restart = true) =>
    (await (await as(user)).rpc("set_change_notice", { p_event_id: eventId, p_text: text, p_restart: restart })).error;
  const group = async () => (await adminClient(env).from("guest_groups").select("sent_at, reminded_at, change_notified_at").eq("id", groupId).single()).data!;
  const event = async () => (await adminClient(env).from("events").select("change_notice, change_notice_at").eq("id", eventId).single()).data!;

  beforeAll(async () => {
    owner = await createTestUser(env, "ms-owner");
    editor = await createTestUser(env, "ms-editor");
    viewer = await createTestUser(env, "ms-viewer");
    stranger = await createTestUser(env, "ms-otro");
    users.push(owner, editor, viewer, stranger);
    const admin = adminClient(env);
    const members = await admin.from("organization_members").insert([
      { organization_id: owner.organizationId, user_id: editor.id, role: "editor" },
      { organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" },
    ]);
    if (members.error) throw members.error;
    eventId = await createTestEvent(env, {
      organization_id: owner.organizationId, type: "wedding", name: "Con mensajes", slug, timezone: "America/Mexico_City",
      starts_at_local: `${nextYear}-06-14T18:00`, rsvp_deadline_local: `${nextYear}-05-15T23:59`, template_id: "romantic",
    });
    await admin.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle Ficticia 123" });
    await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const created = await (await as(owner)).from("guest_groups").insert({ event_id: eventId, name: "Familia Mensaje", passes: 2 }).select("id").single();
    if (created.error) throw created.error;
    groupId = created.data.id;
    const published = await (await as(owner)).rpc("publish_invitation", { p_event_id: eventId });
    if (published.error) throw published.error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("owner y editor marcan y desmarcan; cada tipo usa su propia fecha", async () => {
    expect(await mark(owner, "reminder")).toBeUndefined();
    expect(await group()).toMatchObject({ sent_at: null, reminded_at: expect.any(String), change_notified_at: null });
    expect(await mark(editor, "change")).toBeUndefined();
    expect(await mark(owner, "reminder", false)).toBeUndefined();
    expect(await group()).toMatchObject({ reminded_at: null, change_notified_at: expect.any(String) });
    expect(await mark(owner, "otro")).toBe("INVALID_PAYLOAD");
  });

  it("viewer, ajenos y anónimos no pueden marcar ni escribir avisos", async () => {
    const before = [await group(), await event()];
    for (const user of [viewer, stranger]) {
      expect(await mark(user, "reminder")).toBe("NOT_FOUND");
      expect((await notice(user, "Cambio intruso"))?.message).toBe("NOT_FOUND");
    }
    expect((await anonClient(env).rpc("mark_group_message", { p_group_id: groupId, p_kind: "reminder", p_done: true })).error).not.toBeNull();
    expect((await anonClient(env).rpc("set_change_notice", { p_event_id: eventId, p_text: "Hola", p_restart: true })).error).not.toBeNull();
    expect([await group(), await event()]).toEqual(before);
  });

  it("corregir el aviso conserva la fecha; empezar uno nuevo la reinicia; terminar lo borra", async () => {
    expect(await notice(owner, "Será a las 8 pm")).toBeNull();
    const first = await event();
    expect(await mark(owner, "change")).toBeUndefined();
    expect(Date.parse((await group()).change_notified_at!)).toBeGreaterThanOrEqual(Date.parse(first.change_notice_at!));
    expect(await notice(owner, "Será a las 8:00 p. m.", false)).toBeNull();
    expect(await event()).toEqual({ change_notice: "Será a las 8:00 p. m.", change_notice_at: first.change_notice_at });
    expect(await notice(owner, "Cambió el lugar")).toBeNull();
    expect(Date.parse((await event()).change_notice_at!)).toBeGreaterThan(Date.parse((await group()).change_notified_at!));
    expect((await notice(owner, "x"))?.code).toBe("23514");
    expect(await notice(owner, null)).toBeNull();
    expect(await event()).toEqual({ change_notice: null, change_notice_at: null });
  });

  it("los textos exigen {enlace} y, en el aviso, {cambio}", async () => {
    const own = await as(owner);
    const update = async (values: { reminder_template?: string; change_template?: string }) => (await own.from("events").update(values).eq("id", eventId)).error?.code;
    expect(await update({ reminder_template: "Hola" })).toBe("23514");
    expect(await update({ change_template: "Hola {enlace}" })).toBe("23514");
    expect(await update({ reminder_template: "Hola {enlace}", change_template: "{cambio} {enlace}" })).toBeUndefined();
  });

  it("nada de esto sale en la invitación ni cuenta como cambio sin publicar", async () => {
    expect(await notice(owner, "AVISO-INTERNO")).toBeNull();
    const payload = await adminClient(env).rpc("get_public_invitation", { p_slug: slug });
    expect(payload.data).not.toBeNull();
    expect(JSON.stringify(payload.data)).not.toContain("AVISO-INTERNO");
    const state = await (await as(owner)).rpc("get_publication_state", { p_event_id: eventId });
    expect(state.data).toMatchObject({ hasUnpublishedChanges: false });
  });

  it("en un evento archivado no se puede escribir", async () => {
    expect((await adminClient(env).from("events").update({ status: "archived" }).eq("id", eventId)).error).toBeNull();
    expect(await mark(owner, "reminder")).toBeDefined();
    expect(await notice(owner, "Tarde")).not.toBeNull();
  });
});
