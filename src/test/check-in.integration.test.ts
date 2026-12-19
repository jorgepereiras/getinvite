import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestEvent, createTestUser, deleteTestUsers, readTestEnv, signedInClient, type TestEnv, type TestUser } from "./supabase-test-env";

/** Pase digital y registro de entrada (migración 0025) contra Supabase REAL. */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("pase y registro de entrada (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser, editor: TestUser, viewer: TestUser, stranger: TestUser;
  let eventId: string, strangerEventId: string, groupId: string, guestId: string;
  const sessions = new Map<string, Awaited<ReturnType<typeof signedInClient>>>();

  const as = async (user: TestUser) => {
    if (!sessions.has(user.id)) sessions.set(user.id, await signedInClient(env, user));
    return sessions.get(user.id)!;
  };
  const register = async (user: TestUser, people: number, submission: string = crypto.randomUUID(), event = eventId) =>
    (await (await as(user)).rpc("register_check_in", { p_event_id: event, p_group_id: groupId, p_people: people, p_method: "qr", p_submission: submission })).error?.message;
  const active = async () => {
    const { data, error } = await adminClient(env).from("check_ins").select("id, people, created_by").eq("group_id", groupId).is("voided_at", null).order("created_at");
    if (error) throw error;
    return data;
  };
  const entered = async () => (await active()).reduce((sum, row) => sum + row.people, 0);
  const undo = async (user: TestUser, id: string) => (await (await as(user)).rpc("void_check_in", { p_check_in_id: id })).error?.message;
  const tokens = async () => (await adminClient(env).from("guest_groups").select("access_token, pass_token").eq("id", groupId).single()).data!;
  const invitation = async () =>
    (await adminClient(env).rpc("get_group_invitation", { p_token: (await tokens()).access_token })).data as { pass: { token: string; people: number } | null };

  beforeAll(async () => {
    [owner, editor, viewer, stranger] = await Promise.all(["ci-owner", "ci-editor", "ci-viewer", "ci-otro"].map((name) => createTestUser(env, name))) as [TestUser, TestUser, TestUser, TestUser];
    users.push(owner, editor, viewer, stranger);
    const admin = adminClient(env);
    const members = await admin.from("organization_members").insert([
      { organization_id: owner.organizationId, user_id: editor.id, role: "editor" },
      { organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" },
    ]);
    if (members.error) throw members.error;
    const base = { type: "wedding" as const, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00`, rsvp_deadline_local: `${nextYear}-05-15T23:59`, template_id: "romantic" };
    eventId = await createTestEvent(env, { ...base, organization_id: owner.organizationId, name: "Con entrada", slug: `entrada-${RUN}` });
    strangerEventId = await createTestEvent(env, { ...base, organization_id: stranger.organizationId, name: "Ajeno", slug: `entrada-ajena-${RUN}` });
    await admin.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle Ficticia 123" });
    await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const group = await (await as(owner)).from("guest_groups").insert({ event_id: eventId, name: "Familia Puerta", passes: 4 }).select("id").single();
    if (group.error) throw group.error;
    groupId = group.data.id;
    const guest = await admin.from("guests").insert({ event_id: eventId, group_id: groupId, full_name: "Paula Puerta" }).select("id").single();
    if (guest.error) throw guest.error;
    guestId = guest.data.id;
    const published = await (await as(owner)).rpc("publish_invitation", { p_event_id: eventId });
    if (published.error) throw published.error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("el pase aparece solo con alguien confirmado y su token no abre la invitación", async () => {
    expect((await invitation()).pass).toBeNull();
    const confirmed = await adminClient(env).from("guests").update({ rsvp_status: "attending" }).eq("id", guestId);
    expect(confirmed.error).toBeNull();
    const { access_token, pass_token } = await tokens();
    expect((await invitation()).pass).toEqual({ token: pass_token, people: 1 });
    expect(pass_token).not.toBe(access_token);
    expect((await adminClient(env).rpc("get_group_invitation", { p_token: pass_token })).data).toBeNull();
  });

  it("regenerar el enlace cambia también el pase; nadie puede escribirlo a mano", async () => {
    const before = await tokens();
    expect((await (await as(owner)).rpc("regenerate_group_token", { p_group_id: groupId })).error).toBeNull();
    const after = await tokens();
    expect(after.access_token).not.toBe(before.access_token);
    expect(after.pass_token).not.toBe(before.pass_token);
    expect((await (await as(owner)).from("guest_groups").update({ pass_token: before.pass_token }).eq("id", groupId)).error).not.toBeNull();
  });

  it("owner y editor registran entradas parciales; un reintento no duplica", async () => {
    const submission = crypto.randomUUID();
    expect(await register(owner, 1, submission)).toBeUndefined();
    expect(await register(owner, 1, submission)).toBeUndefined();
    expect(await register(editor, 2)).toBeUndefined();
    expect(await active()).toMatchObject([{ people: 1, created_by: owner.id }, { people: 2, created_by: editor.id }]);
  });

  it("no supera los pases y permite deshacer sin borrar el registro", async () => {
    expect(await register(owner, 2)).toBe("CHECK_IN_FULL");
    expect(await register(owner, 0)).toBe("INVALID_PAYLOAD");
    const [first] = await active();
    expect(await undo(editor, first!.id)).toBeUndefined();
    expect(await entered()).toBe(2);
    expect((await adminClient(env).from("check_ins").select("voided_by").eq("id", first!.id).single()).data).toEqual({ voided_by: editor.id });
    expect(await register(owner, 2)).toBeUndefined();
    expect(await entered()).toBe(4);
  });

  it("varios escáneres a la vez no superan los pases", async () => {
    for (const row of await active()) await undo(owner, row.id);
    const results = await Promise.all([owner, editor, owner, editor, owner, editor].map((user) => register(user, 1)));
    expect(results.filter((message) => message === undefined)).toHaveLength(4);
    expect(results.filter((message) => message === "CHECK_IN_FULL")).toHaveLength(2);
    expect(await entered()).toBe(4);
  });

  it("viewer solo consulta; ajenos y anónimos no ven ni registran", async () => {
    const [row] = await active();
    for (const user of [viewer, stranger]) {
      expect(await register(user, 1)).toBe("NOT_FOUND");
      expect(await undo(user, row!.id)).toBe("NOT_FOUND");
    }
    // Un grupo de otro evento no se registra en el propio.
    expect(await register(stranger, 1, undefined, strangerEventId)).toBe("NOT_FOUND");
    expect((await (await as(viewer)).from("check_ins").select("id").eq("event_id", eventId)).data?.length).toBeGreaterThan(0);
    expect((await (await as(stranger)).from("check_ins").select("id").eq("event_id", eventId)).data).toEqual([]);
    expect((await anonClient(env).from("check_ins").select("id")).error).not.toBeNull();
    expect((await anonClient(env).rpc("register_check_in", { p_event_id: eventId, p_group_id: groupId, p_people: 1, p_method: "qr", p_submission: crypto.randomUUID() })).error).not.toBeNull();
  });

  it("ni el owner escribe la tabla directamente", async () => {
    const own = await as(owner);
    const [row] = await active();
    expect((await own.from("check_ins").insert({ event_id: eventId, group_id: groupId, people: 1, method: "qr", client_submission_id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await own.from("check_ins").update({ people: 9 }).eq("id", row!.id)).error).not.toBeNull();
    expect((await own.from("check_ins").delete().eq("id", row!.id)).error).not.toBeNull();
    expect(await entered()).toBe(4);
  });
});
