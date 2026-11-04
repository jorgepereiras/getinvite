import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createTestEvent,
  createTestUser,
  deleteTestUsers,
  readTestEnv,
  signedInClient,
  type TestEnv,
  type TestUser,
} from "./supabase-test-env";

/**
 * Distribución de invitaciones contra Supabase REAL (F-10, F-14, F-15):
 * lectura del enlace por token, revocación (regenerar), QR que solo codifica
 * la URL, plantilla de WhatsApp y marca de envío.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;
const SITE = "https://getinvite.test";

async function readQr(url: string): Promise<string | null> {
  const png = await QRCode.toBuffer(url, { type: "png", width: 1024, margin: 4, errorCorrectionLevel: "M" });
  const image = PNG.sync.read(png);
  return jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data ?? null;
}

describeIf("distribución de invitaciones (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  let eventId: string;
  let group: { id: string; access_token: string };

  const byToken = async (token: string) => (await adminClient(env).rpc("get_group_invitation", { p_token: token })).data as { group: { name: string } } | null;

  beforeAll(async () => {
    owner = await createTestUser(env, "sh-owner");
    viewer = await createTestUser(env, "sh-viewer");
    stranger = await createTestUser(env, "sh-otro");
    users.push(owner, viewer, stranger);
    await adminClient(env).from("organization_members").insert({ organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" });
    eventId = await createTestEvent(env, {
      organization_id: owner.organizationId,
      type: "xv",
      name: "XV de Sofía",
      slug: `share-${RUN}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${nextYear}-09-20T19:00`,
      rsvp_deadline_local: `${nextYear}-08-31T23:59`,
      template_id: "celebration",
    });
    const own = await signedInClient(env, owner);
    await own.from("event_locations").insert({ event_id: eventId, name: "Salón", address: "Calle 456 xyz" });
    await adminClient(env).from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const created = await own.from("guest_groups").insert({ event_id: eventId, name: "Familia Compartir", passes: 2, phone_e164: "+525512345678" }).select("id, access_token").single();
    if (created.error) throw created.error;
    group = created.data;
    const published = await own.rpc("publish_invitation", { p_event_id: eventId });
    if (published.error) throw published.error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("token seguro: 24 caracteres base64url (144 bits), distinto por grupo y no derivado del nombre", async () => {
    const own = await signedInClient(env, owner);
    const other = await own.from("guest_groups").insert({ event_id: eventId, name: "Familia Compartir", passes: 1 }).select("access_token").single();
    expect(group.access_token).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(other.data?.access_token).not.toBe(group.access_token);
    expect(group.access_token.toLowerCase()).not.toContain("familia");
  });

  it("lectura: el QR codifica solo la URL y esa URL abre el grupo", async () => {
    const link = `${SITE}/i/${group.access_token}`;
    const decoded = await readQr(link);
    expect(decoded).toBe(link);
    expect(decoded).not.toMatch(/Familia|5512345678/);
    const token = new URL(decoded!).pathname.split("/").pop()!;
    expect((await byToken(token))?.group.name).toBe("Familia Compartir");
  });

  it("revocación: regenerar invalida el enlace (y su QR) de inmediato; el nuevo funciona", async () => {
    const oldLink = `${SITE}/i/${group.access_token}`;
    const own = await signedInClient(env, owner);
    const { data: newToken, error } = await own.rpc("regenerate_group_token", { p_group_id: group.id });
    expect(error).toBeNull();
    const oldToken = new URL((await readQr(oldLink))!).pathname.split("/").pop()!;
    expect(await byToken(oldToken)).toBeNull();
    expect((await byToken(newToken as string))?.group.name).toBe("Familia Compartir");
    // Un viewer o alguien ajeno no puede revocar.
    expect((await (await signedInClient(env, viewer)).rpc("regenerate_group_token", { p_group_id: group.id })).error?.message).toBe("NOT_FOUND");
    expect((await (await signedInClient(env, stranger)).rpc("regenerate_group_token", { p_group_id: group.id })).error?.message).toBe("NOT_FOUND");
  });

  it("plantilla de WhatsApp: la base exige {enlace} y ≤ 1000; el viewer no la edita", async () => {
    const own = await signedInClient(env, owner);
    expect((await own.from("events").update({ whatsapp_template: "Hola {grupo}" }).eq("id", eventId)).error).not.toBeNull();
    expect((await own.from("events").update({ whatsapp_template: `${"a".repeat(1000)}{enlace}` }).eq("id", eventId)).error).not.toBeNull();
    expect((await own.from("events").update({ whatsapp_template: "¡Hola {grupo}! {enlace}" }).eq("id", eventId).select("whatsapp_template").single()).data?.whatsapp_template).toBe("¡Hola {grupo}! {enlace}");
    const byViewer = await (await signedInClient(env, viewer)).from("events").update({ whatsapp_template: "X {enlace}" }).eq("id", eventId).select("id");
    expect(byViewer.data ?? []).toEqual([]);
  });

  it("marca de envío: owner sí; viewer y otra organización no", async () => {
    const now = new Date().toISOString();
    const own = await signedInClient(env, owner);
    expect((await own.from("guest_groups").update({ sent_at: now }).eq("id", group.id).select("sent_at").single()).data?.sent_at).not.toBeNull();
    for (const user of [viewer, stranger]) {
      const result = await (await signedInClient(env, user)).from("guest_groups").update({ sent_at: null }).eq("id", group.id).select("id");
      expect(result.data ?? []).toEqual([]);
    }
    const stats = await own.from("event_stats").select("groups_sent").eq("event_id", eventId).single();
    expect(Number(stats.data?.groups_sent)).toBe(1);
  });
});
