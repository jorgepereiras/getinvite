import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildInvitationModel } from "@/templates/schema/invitation";
import {
  adminClient,
  createTestUser,
  deleteTestUsers,
  readTestEnv,
  signedInClient,
  type TestEnv,
  type TestUser,
} from "./supabase-test-env";

/**
 * Editor y publicación separada contra Supabase REAL: guardado atómico,
 * autorización, conflictos de versión, borrador vs. versión publicada y
 * renderizado del JSON después de guardar.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

type SectionRow = { id: string; type: string; is_visible: boolean; sort_order: number };

describeIf("editor de invitaciones (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  let eventId: string;
  let rows: SectionRow[];
  const slug = `editor-${RUN}`;

  const draft = (heroTitle: string, mutate?: (s: { id: string; type: string; isVisible: boolean; sortOrder: number; schemaVersion: number; config: object }[]) => void) => {
    const sections = rows.map((row) => ({
      id: row.id,
      type: row.type,
      isVisible: row.is_visible,
      sortOrder: row.sort_order,
      schemaVersion: 1,
      config: row.type === "hero" ? { title: heroTitle } : {},
    }));
    mutate?.(sections);
    return sections;
  };
  const version = async () => (await adminClient(env).from("events").select("version").eq("id", eventId).single()).data!.version;

  beforeAll(async () => {
    owner = await createTestUser(env, "ed-owner");
    viewer = await createTestUser(env, "ed-viewer");
    stranger = await createTestUser(env, "ed-otro");
    users.push(owner, viewer, stranger);
    await adminClient(env).from("organization_members").insert({ organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" });
    const client = await signedInClient(env, owner);
    const { data, error } = await client
      .from("events")
      .insert({ organization_id: owner.organizationId, type: "wedding", name: "Boda editor", slug, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` })
      .select("id")
      .single();
    if (error) throw error;
    eventId = data.id;
    await client.from("events").update({ template_id: "romantic", rsvp_deadline_local: `${nextYear}-05-15T23:59` }).eq("id", eventId);
    await client.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle 123 abc" });
    rows = (await client.from("event_sections").select("id, type, is_visible, sort_order").eq("event_id", eventId).order("sort_order")).data!;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("el owner guarda tema y secciones; la versión sube", async () => {
    const client = await signedInClient(env, owner);
    const before = await version();
    const { data, error } = await client.rpc("save_invitation_draft", {
      p_event_id: eventId,
      p_expected_version: before,
      p_theme: { schemaVersion: 1, paletteId: "sage", fontPairingId: "classic" },
      p_sections: draft("Ana & Diego"),
    });
    expect(error).toBeNull();
    expect(data).toBeGreaterThan(before);
  });

  it("el renderizador usa lo guardado (vista previa del borrador)", async () => {
    const client = await signedInClient(env, owner);
    const { data } = await client.rpc("get_invitation_preview", { p_event_id: eventId });
    const model = buildInvitationModel(data);
    const hero = model.sections.find((section) => section.type === "hero");
    expect(hero?.type === "hero" && hero.config.title).toBe("Ana & Diego");
    expect(model.theme.palette.id).toBe("sage");
    expect(model.theme.fonts.id).toBe("classic");
    expect(model.issues).toEqual([]);
  });

  it("ocultar y reordenar secciones se refleja en el renderizado", async () => {
    const client = await signedInClient(env, owner);
    const { error } = await client.rpc("save_invitation_draft", {
      p_event_id: eventId,
      p_expected_version: await version(),
      p_theme: { schemaVersion: 1 },
      p_sections: draft("Ana & Diego", (sections) => {
        const countdown = sections.find((s) => s.type === "countdown")!;
        const details = sections.find((s) => s.type === "event_details")!;
        [countdown.sortOrder, details.sortOrder] = [details.sortOrder, countdown.sortOrder];
        sections.find((s) => s.type === "dress_code")!.isVisible = false;
      }),
    });
    expect(error).toBeNull();
    const { data } = await client.rpc("get_invitation_preview", { p_event_id: eventId });
    const types = buildInvitationModel(data).sections.map((section) => section.type);
    expect(types.indexOf("countdown")).toBeLessThan(types.indexOf("event_details"));
    expect(types).not.toContain("dress_code");
  });

  it("versión obsoleta: VERSION_CONFLICT (no sobrescribe)", async () => {
    const client = await signedInClient(env, owner);
    const { error } = await client.rpc("save_invitation_draft", {
      p_event_id: eventId,
      p_expected_version: 1,
      p_theme: {},
      p_sections: draft("Viejo"),
    });
    expect(error?.message).toBe("VERSION_CONFLICT");
  });

  it("viewer y usuario ajeno no pueden guardar ni publicar", async () => {
    for (const user of [viewer, stranger]) {
      const client = await signedInClient(env, user);
      const save = await client.rpc("save_invitation_draft", {
        p_event_id: eventId,
        p_expected_version: await version(),
        p_theme: {},
        p_sections: draft("Intruso"),
      });
      expect(save.error?.message).toBe("NOT_FOUND");
      const publish = await client.rpc("publish_invitation", { p_event_id: eventId });
      expect(publish.error?.message).toBe("NOT_FOUND");
    }
  });

  it("un evento no publicado no está disponible públicamente", async () => {
    await adminClient(env).from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const { data } = await adminClient(env).rpc("get_public_invitation", { p_slug: slug });
    expect(data).toBeNull();
  });

  it("publicar crea la versión pública; guardar después NO la cambia hasta publicar cambios", async () => {
    const client = await signedInClient(env, owner);
    const published = await client.rpc("publish_invitation", { p_event_id: eventId });
    expect(published.error).toBeNull();
    const heroOf = async () => {
      const { data } = await adminClient(env).rpc("get_public_invitation", { p_slug: slug });
      const hero = buildInvitationModel(data).sections.find((section) => section.type === "hero");
      return hero?.type === "hero" ? hero.config.title : undefined;
    };
    expect(await heroOf()).toBe("Ana & Diego");

    await client.rpc("save_invitation_draft", {
      p_event_id: eventId,
      p_expected_version: await version(),
      p_theme: {},
      p_sections: draft("Cambio en borrador"),
    });
    expect(await heroOf()).toBe("Ana & Diego");
    const state = await client.rpc("get_publication_state", { p_event_id: eventId });
    expect((state.data as { hasUnpublishedChanges: boolean }).hasUnpublishedChanges).toBe(true);

    await client.rpc("publish_invitation", { p_event_id: eventId });
    expect(await heroOf()).toBe("Cambio en borrador");
    const after = await client.rpc("get_publication_state", { p_event_id: eventId });
    expect((after.data as { hasUnpublishedChanges: boolean }).hasUnpublishedChanges).toBe(false);
  });

  it("subir una imagen a Storage solo en la ruta del evento propio", async () => {
    const client = await signedInClient(env, owner);
    const mediaId = crypto.randomUUID();
    const webp = new Uint8Array([82, 73, 70, 70, 26, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 13, 0, 0, 0, 47, 0, 0, 0, 16, 7, 16, 17, 17, 136, 136, 254, 7, 0]);
    const path = `org/${owner.organizationId}/event/${eventId}/${mediaId}-1600.webp`;
    const ok = await client.storage.from("event-media").upload(path, webp, { contentType: "image/webp" });
    expect(ok.error).toBeNull();
    const other = await signedInClient(env, stranger);
    const denied = await other.storage.from("event-media").upload(path.replace("1600", "800"), webp, { contentType: "image/webp" });
    expect(denied.error).not.toBeNull();
    await client.storage.from("event-media").remove([path]);
  });
});
