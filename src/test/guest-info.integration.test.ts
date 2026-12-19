import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mediaObjectPaths } from "@/lib/media/storage-paths";
import { buildInvitationModel } from "@/templates/schema/invitation";
import {
  adminClient,
  anonClient,
  createTestEvent,
  createTestUser,
  deleteTestUsers,
  readTestEnv,
  signedInClient,
  type TestEnv,
  type TestUser,
} from "./supabase-test-env";

/** Personas importantes, hospedaje y tipo/foto de lugares (migración 0023) contra Supabase REAL. */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("personas, hospedaje y lugares (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser, editor: TestUser, viewer: TestUser, stranger: TestUser;
  const slug = `personas-${RUN}`;
  let eventId: string, otherEventId: string, ownPhoto: string, foreignPhoto: string;

  const as = (user: TestUser) => signedInClient(env, user);
  const addPhoto = async (event: string) => {
    const id = crypto.randomUUID();
    const paths = mediaObjectPaths(owner.organizationId, event, id, "webp");
    const { error } = await adminClient(env)
      .from("event_media")
      .insert({ id, event_id: event, path_large: paths.large, path_small: paths.small, width: 1200, height: 1600, bytes: 1000 });
    if (error) throw error;
    return id;
  };
  const people = async () => (await adminClient(env).from("event_people").select("id, name, media_id").eq("event_id", eventId).order("sort_order").order("created_at")).data!;
  const publicModel = async () => buildInvitationModel((await adminClient(env).rpc("get_public_invitation", { p_slug: slug })).data);
  const pending = async () =>
    ((await (await as(owner)).rpc("get_publication_state", { p_event_id: eventId })).data as { hasUnpublishedChanges: boolean }).hasUnpublishedChanges;

  beforeAll(async () => {
    owner = await createTestUser(env, "gi-owner");
    editor = await createTestUser(env, "gi-editor");
    viewer = await createTestUser(env, "gi-viewer");
    stranger = await createTestUser(env, "gi-otro");
    users.push(owner, editor, viewer, stranger);
    const admin = adminClient(env);
    const members = await admin.from("organization_members").insert([
      { organization_id: owner.organizationId, user_id: editor.id, role: "editor" },
      { organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" },
    ]);
    if (members.error) throw members.error;
    const base = { organization_id: owner.organizationId, type: "wedding" as const, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` };
    eventId = await createTestEvent(env, { ...base, name: "Con personas", slug, template_id: "romantic", rsvp_deadline_local: `${nextYear}-05-15T23:59` });
    otherEventId = await createTestEvent(env, { ...base, name: "Otro", slug: `${slug}-otro` });
    await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    ownPhoto = await addPhoto(eventId);
    foreignPhoto = await addPhoto(otherEventId);
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("owner y editor agregan personas; viewer, ajenos y anónimos no", async () => {
    expect((await (await as(owner)).from("event_people").insert({ event_id: eventId, name: "Ana", role: "Dama", media_id: ownPhoto })).error).toBeNull();
    expect((await (await as(editor)).from("event_people").insert({ event_id: eventId, name: "Beto" })).error).toBeNull();
    for (const user of [viewer, stranger]) {
      const client = await as(user);
      expect((await client.from("event_people").insert({ event_id: eventId, name: "Intruso" })).error).not.toBeNull();
      expect((await client.from("event_lodgings").insert({ event_id: eventId, name: "Intruso" })).error).not.toBeNull();
      await client.from("event_people").delete().eq("event_id", eventId);
    }
    expect((await (await as(stranger)).from("event_people").select("id").eq("event_id", eventId)).data).toEqual([]);
    expect((await anonClient(env).from("event_people").select("id")).error).not.toBeNull();
    expect((await anonClient(env).from("event_lodgings").select("id")).error).not.toBeNull();
    expect((await people()).map((p) => p.name)).toEqual(["Ana", "Beto"]);
  });

  it("no acepta fotos de otro evento, ni en personas ni en lugares", async () => {
    const client = await as(owner);
    expect((await client.from("event_people").insert({ event_id: eventId, name: "Carla", media_id: foreignPhoto })).error?.code).toBe("23503");
    const place = { event_id: eventId, name: "Jardín", address: "Calle Ficticia 123" };
    expect((await client.from("event_locations").insert({ ...place, media_id: foreignPhoto })).error?.code).toBe("23503");
    expect((await client.from("event_locations").insert({ ...place, kind: "fiesta" })).error?.code).toBe("23514");
    expect((await client.from("event_locations").insert({ ...place, kind: "reception", media_id: ownPhoto })).error).toBeNull();
  });

  it("reordena con la lista completa; incompleta, repetida o sin permiso se rechaza", async () => {
    const [ana, beto] = (await people()).map((p) => p.id) as [string, string];
    const order = async (user: TestUser, ids: string[]) => (await (await as(user)).rpc("set_people_order", { p_event_id: eventId, p_ids: ids })).error?.message;
    expect(await order(editor, [beto, ana])).toBeUndefined();
    expect((await people()).map((p) => p.name)).toEqual(["Beto", "Ana"]);
    expect(await order(owner, [ana])).toBe("INVALID_PAYLOAD");
    expect(await order(owner, [ana, ana])).toBe("INVALID_PAYLOAD");
    expect(await order(owner, [ana, crypto.randomUUID()])).toBe("NOT_FOUND");
    expect(await order(viewer, [ana, beto])).toBe("NOT_FOUND");
    expect(await order(stranger, [ana, beto])).toBe("INVALID_PAYLOAD");
    expect((await people()).map((p) => p.name)).toEqual(["Beto", "Ana"]);
  });

  it("límites: 9 personas, 5 hoteles, enlaces https y teléfono válido", async () => {
    const client = await as(owner);
    const person = (n: number) => ({ event_id: otherEventId, name: `Persona ${n}` });
    expect((await client.from("event_people").insert(Array.from({ length: 9 }, (_, n) => person(n)))).error).toBeNull();
    expect((await client.from("event_people").insert(person(10))).error).not.toBeNull();
    const hotel = (extra: object = {}) => ({ event_id: otherEventId, name: "Hotel", ...extra });
    expect((await client.from("event_lodgings").insert(hotel({ booking_url: "http://hotel.example" }))).error?.code).toBe("23514");
    expect((await client.from("event_lodgings").insert(hotel({ phone: "llámame" }))).error?.code).toBe("23514");
    expect((await client.from("event_lodgings").insert(Array.from({ length: 5 }, () => hotel()))).error).toBeNull();
    expect((await client.from("event_lodgings").insert(hotel())).error).not.toBeNull();
  });

  it("los invitados ven personas y hoteles solo con la sección visible y después de publicar", async () => {
    const client = await as(owner);
    expect((await client.from("event_lodgings").insert({ event_id: eventId, name: "Hotel Uno", discount_code: "BODA" })).error).toBeNull();
    expect((await client.rpc("publish_invitation", { p_event_id: eventId })).error).toBeNull();
    let model = await publicModel();
    expect(model.people).toEqual([]);
    expect(model.lodgings).toEqual([]);
    expect(model.locations[0]).toMatchObject({ kind: "reception", photo: { width: 1200 } });

    const shown = await adminClient(env).from("event_sections").update({ is_visible: true }).eq("event_id", eventId).in("type", ["important_people", "lodging"]);
    expect(shown.error).toBeNull();
    expect((await publicModel()).people).toEqual([]);
    expect(await pending()).toBe(true);
    expect((await client.rpc("publish_invitation", { p_event_id: eventId })).error).toBeNull();
    expect(await pending()).toBe(false);
    model = await publicModel();
    expect(model.people.map((p) => p.name)).toEqual(["Beto", "Ana"]);
    expect(model.people[1]).toMatchObject({ role: "Dama", photo: { width: 1200 } });
    expect(model.lodgings).toMatchObject([{ name: "Hotel Uno", discountCode: "BODA" }]);
  });

  it("eliminar la foto conserva a la persona y el lugar", async () => {
    expect((await (await as(owner)).from("event_media").delete().eq("id", ownPhoto)).error).toBeNull();
    expect((await people()).map((p) => [p.name, p.media_id])).toEqual([["Beto", null], ["Ana", null]]);
    expect((await adminClient(env).from("event_locations").select("media_id").eq("event_id", eventId)).data).toEqual([{ media_id: null }]);
  });

  it("en un evento archivado no se puede escribir", async () => {
    expect((await adminClient(env).from("events").update({ status: "archived" }).eq("id", eventId)).error).toBeNull();
    const client = await as(owner);
    expect((await client.from("event_people").insert({ event_id: eventId, name: "Tarde" })).error).not.toBeNull();
    expect((await client.from("event_lodgings").insert({ event_id: eventId, name: "Tarde" })).error).not.toBeNull();
  });
});
