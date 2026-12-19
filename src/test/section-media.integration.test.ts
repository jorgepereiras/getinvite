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

/** Fotos por sección (migración 0021) contra Supabase REAL: permisos, pertenencia, orden y publicación. */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("fotos por sección (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let editor: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  const slug = `seccion-fotos-${RUN}`;
  let eventId: string;
  let otherEventId: string;
  let story: string;
  let photos: string[];
  let foreignPhoto: string;

  const addPhoto = async (event: string, alt: string) => {
    const id = crypto.randomUUID();
    const paths = mediaObjectPaths(owner.organizationId, event, id, "webp");
    const { error } = await adminClient(env)
      .from("event_media")
      .insert({ id, event_id: event, path_large: paths.large, path_small: paths.small, width: 1200, height: 1600, bytes: 1000, alt_text: alt });
    if (error) throw error;
    return id;
  };
  const set = async (user: TestUser, ids: string[], slot = "photos", section = story) =>
    (await signedInClient(env, user)).rpc("set_section_media", { p_section_id: section, p_slot: slot, p_media_ids: ids });
  const current = async () => {
    const { data, error } = await adminClient(env).from("event_section_media").select("media_id").eq("section_id", story).eq("slot", "photos").order("position");
    if (error) throw error;
    return data.map((row) => row.media_id);
  };
  const publicStoryAlts = async () => {
    const { data } = await adminClient(env).rpc("get_public_invitation", { p_slug: slug });
    const section = buildInvitationModel(data).sections.find((item) => item.type === "story");
    return (section?.media.photos ?? []).map((item) => item.alt);
  };

  beforeAll(async () => {
    owner = await createTestUser(env, "sm-owner");
    editor = await createTestUser(env, "sm-editor");
    viewer = await createTestUser(env, "sm-viewer");
    stranger = await createTestUser(env, "sm-otro");
    users.push(owner, editor, viewer, stranger);
    const admin = adminClient(env);
    const members = await admin.from("organization_members").insert([
      { organization_id: owner.organizationId, user_id: editor.id, role: "editor" },
      { organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" },
    ]);
    if (members.error) throw members.error;
    const base = { organization_id: owner.organizationId, type: "wedding" as const, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` };
    eventId = await createTestEvent(env, { ...base, name: "Con fotos", slug, template_id: "romantic", rsvp_deadline_local: `${nextYear}-05-15T23:59` });
    otherEventId = await createTestEvent(env, { ...base, name: "Otro", slug: `${slug}-otro` });
    await admin.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle Ficticia 123" });
    await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const updated = await admin.from("event_sections").update({ is_visible: true, content: { text: "Nuestra historia" } }).eq("event_id", eventId).eq("type", "story").select("id").single();
    if (updated.error) throw updated.error;
    story = updated.data.id;
    photos = [await addPhoto(eventId, "uno"), await addPhoto(eventId, "dos"), await addPhoto(eventId, "tres")];
    foreignPhoto = await addPhoto(otherEventId, "ajena");
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("owner y editor guardan la lista en orden y pueden reordenarla", async () => {
    expect((await set(owner, [photos[0]!, photos[1]!])).error).toBeNull();
    expect(await current()).toEqual([photos[0], photos[1]]);
    expect((await set(editor, [photos[1]!, photos[2]!, photos[0]!])).error).toBeNull();
    expect(await current()).toEqual([photos[1], photos[2], photos[0]]);
  });

  it("viewer, otra organización y anónimos no pueden cambiarla", async () => {
    const before = await current();
    for (const user of [viewer, stranger]) expect((await set(user, [])).error?.message).toBe("NOT_FOUND");
    expect((await anonClient(env).rpc("set_section_media", { p_section_id: story, p_slot: "photos", p_media_ids: [] })).error).not.toBeNull();
    expect(await current()).toEqual(before);
  });

  it("no hay escritura directa en la tabla, ni siquiera para el owner", async () => {
    const client = await signedInClient(env, owner);
    expect((await client.from("event_section_media").insert({ section_id: story, event_id: eventId, media_id: photos[0]!, slot: "background", position: 0 })).error).not.toBeNull();
    expect((await client.from("event_section_media").delete().eq("section_id", story)).error).not.toBeNull();
  });

  it("solo los miembros leen las relaciones", async () => {
    const read = async (user: TestUser) => (await (await signedInClient(env, user)).from("event_section_media").select("media_id").eq("event_id", eventId)).data ?? [];
    expect(await read(viewer)).toHaveLength(3);
    expect(await read(stranger)).toEqual([]);
    expect((await anonClient(env).from("event_section_media").select("media_id")).error).not.toBeNull();
  });

  it("rechaza fotos de otro evento, repetidas, en exceso y espacios desconocidos", async () => {
    const before = await current();
    expect((await set(owner, [photos[0]!, foreignPhoto])).error?.message).toBe("NOT_FOUND");
    expect((await set(owner, [photos[0]!, photos[0]!])).error?.message).toBe("INVALID_PAYLOAD");
    expect((await set(owner, Array.from({ length: 11 }, () => crypto.randomUUID()))).error?.message).toBe("INVALID_PAYLOAD");
    expect((await set(owner, [], "video")).error?.message).toBe("INVALID_PAYLOAD");
    expect(await current()).toEqual(before);
    // La clave compuesta lo impide incluso con la clave secreta.
    const forced = await adminClient(env).from("event_section_media").insert({ section_id: story, event_id: eventId, media_id: foreignPhoto, slot: "background", position: 0 });
    expect(forced.error?.code).toBe("23503");
  });

  it("los invitados ven las fotos solo después de publicar", async () => {
    const client = await signedInClient(env, owner);
    const state = async () => (await client.rpc("get_publication_state", { p_event_id: eventId })).data as { hasUnpublishedChanges: boolean };
    expect((await set(owner, [])).error).toBeNull();
    expect((await client.rpc("publish_invitation", { p_event_id: eventId })).error).toBeNull();
    expect(await state()).toMatchObject({ hasUnpublishedChanges: false });

    expect((await set(owner, [photos[2]!, photos[0]!])).error).toBeNull();
    expect(await publicStoryAlts()).toEqual([]);
    expect(await state()).toMatchObject({ hasUnpublishedChanges: true });

    expect((await client.rpc("publish_invitation", { p_event_id: eventId })).error).toBeNull();
    expect(await publicStoryAlts()).toEqual(["tres", "uno"]);
  });

  it("una sección sin fotos no agrega la clave media (no altera lo ya publicado)", async () => {
    const { data } = await (await signedInClient(env, owner)).rpc("get_invitation_preview", { p_event_id: eventId });
    const sections = (data as { sections: Record<string, unknown>[] }).sections;
    expect(sections.filter((section) => "media" in section).map((section) => section.type)).toEqual(["story"]);
  });

  it("eliminar una foto la quita de la sección; lo publicado se conserva", async () => {
    const client = await signedInClient(env, owner);
    expect((await client.from("event_media").delete().eq("id", photos[2]!)).error).toBeNull();
    expect(await current()).toEqual([photos[0]]);
    expect(await publicStoryAlts()).toEqual(["tres", "uno"]);
  });

  it("en un evento archivado no se pueden cambiar", async () => {
    expect((await adminClient(env).from("events").update({ status: "archived" }).eq("id", eventId)).error).toBeNull();
    expect((await set(owner, [])).error?.message).toBe("NOT_FOUND");
  });
});
