import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEMPLATES } from "@/templates/registry";
import { listDueEvents, purgeEvent } from "../../scripts/lib/purge-events.mjs";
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

/**
 * Módulo de eventos contra Supabase REAL (proyecto dev): CRUD y aislamiento RLS
 * por la API de datos con la clave publishable, igual que la aplicación.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;

const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("eventos (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let ownerA: TestUser;
  let editorA: TestUser;
  let viewerA: TestUser;
  let ownerB: TestUser;
  let eventId: string;
  const slug = `evento-prueba-${RUN}`;

  beforeAll(async () => {
    ownerA = await createTestUser(env, "ev-owner-a");
    editorA = await createTestUser(env, "ev-editor-a");
    viewerA = await createTestUser(env, "ev-viewer-a");
    ownerB = await createTestUser(env, "ev-owner-b");
    users.push(ownerA, editorA, viewerA, ownerB);
    const { error } = await adminClient(env).from("organization_members").insert([
      { organization_id: ownerA.organizationId, user_id: editorA.id, role: "editor" },
      { organization_id: ownerA.organizationId, user_id: viewerA.id, role: "viewer" },
    ]);
    if (error) throw error;
  });

  afterAll(async () => {
    // Los eventos impiden borrar organizaciones (RESTRICT): se eliminan primero.
    const admin = adminClient(env);
    await admin
      .from("events")
      .delete()
      .in("organization_id", users.map((user) => user.organizationId));
    await deleteTestUsers(env, users);
  });

  describe("crear", () => {
    it("el catálogo de plantillas de la base coincide con el de código", async () => {
      const client = await signedInClient(env, ownerA);
      const { data } = await client.from("templates").select("id, event_types").order("id");
      expect(data?.map((row) => row.id).sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
      for (const template of TEMPLATES) {
        const row = data?.find((r) => r.id === template.id);
        expect([...(row?.event_types ?? [])].sort()).toEqual([...template.eventTypes].sort());
      }
    });

    it("ADR-032: owner y editor ya no crean eventos (solo el superadmin)", async () => {
      for (const user of [ownerA, editorA]) {
        const client = await signedInClient(env, user);
        const { error } = await client.from("events").insert({
          organization_id: ownerA.organizationId,
          type: "wedding",
          name: "No permitido",
          slug: `cliente-${user.id.slice(0, 6)}-${RUN}`,
          timezone: "America/Mexico_City",
          starts_at_local: `${nextYear}-06-14T18:00`,
        });
        expect(error).not.toBeNull();
      }
    });

    it("un evento creado para la organización: borrador, 13 secciones y visible para el editor", async () => {
      eventId = await createTestEvent(env, {
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "Boda de prueba",
        slug,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
        description: "Nota interna",
      });
      const client = await signedInClient(env, editorA);
      const { data } = await client.from("events").select("id, status, starts_at, organization_id").eq("id", eventId).single();
      expect(data?.status).toBe("draft");
      expect(new Date(data!.starts_at).toISOString()).toBe(`${nextYear}-06-15T00:00:00.000Z`);

      const { count: sections } = await client
        .from("event_sections")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId);
      expect(sections).toBe(13);
    });

    it("el slug es único en toda la plataforma (otra organización no puede repetirlo)", async () => {
      await expect(
        createTestEvent(env, {
          organization_id: ownerB.organizationId,
          type: "xv",
          name: "XV prueba",
          slug,
          timezone: "America/Mexico_City",
          starts_at_local: `${nextYear}-09-20T19:00`,
        }),
      ).rejects.toMatchObject({ code: "23505" });
    });

    it("is_slug_available responde sin revelar a quién pertenece", async () => {
      const client = await signedInClient(env, ownerB);
      const taken = await client.rpc("is_slug_available", { p_slug: slug });
      const free = await client.rpc("is_slug_available", { p_slug: `libre-${RUN}` });
      expect(taken.data).toBe(false);
      expect(free.data).toBe(true);
    });

    it("el viewer no puede crear eventos", async () => {
      const client = await signedInClient(env, viewerA);
      const { error } = await client.from("events").insert({
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "No permitido",
        slug: `viewer-${RUN}`,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
      });
      expect(error).not.toBeNull();
    });

    it("B no puede crear un evento dentro de la organización de A", async () => {
      const client = await signedInClient(env, ownerB);
      const { error } = await client.from("events").insert({
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "Intruso",
        slug: `intruso-${RUN}`,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
      });
      expect(error).not.toBeNull();
    });
  });

  describe("leer y aislamiento", () => {
    it("los miembros de A (incluido viewer) ven el evento", async () => {
      for (const user of [ownerA, editorA, viewerA]) {
        const client = await signedInClient(env, user);
        const { data } = await client.from("events").select("id").eq("id", eventId);
        expect(data).toEqual([{ id: eventId }]);
      }
    });

    it("B no ve el evento, su descripción privada ni sus secciones", async () => {
      const client = await signedInClient(env, ownerB);
      const { data: events } = await client.from("events").select("id, description").eq("id", eventId);
      const { data: sections } = await client.from("event_sections").select("id").eq("event_id", eventId);
      expect(events).toEqual([]);
      expect(sections).toEqual([]);
    });

    it("un visitante sin sesión no puede leer eventos", async () => {
      const { error } = await anonClient(env).from("events").select("id").limit(1);
      expect(error).not.toBeNull();
    });
  });

  describe("editar", () => {
    it("el editor actualiza nombre, descripción, fecha y zona; starts_at se recalcula", async () => {
      const client = await signedInClient(env, editorA);
      const { data, error } = await client
        .from("events")
        .update({ name: "Boda de prueba editada", timezone: "America/Cancun", starts_at_local: `${nextYear}-06-14T18:00` })
        .eq("id", eventId)
        .select("name, starts_at")
        .single();
      expect(error).toBeNull();
      expect(data?.name).toBe("Boda de prueba editada");
      expect(new Date(data!.starts_at).toISOString()).toBe(`${nextYear}-06-14T23:00:00.000Z`);
    });

    it("NO se puede cambiar la organización propietaria (privilegio de columna)", async () => {
      const client = await signedInClient(env, ownerA);
      const { error } = await client
        .from("events")
        .update({ organization_id: ownerB.organizationId })
        .eq("id", eventId);
      expect(error).not.toBeNull();
      const { data } = await adminClient(env).from("events").select("organization_id").eq("id", eventId).single();
      expect(data?.organization_id).toBe(ownerA.organizationId);
    });

    it("NO se puede cambiar el tipo de evento", async () => {
      const client = await signedInClient(env, ownerA);
      const { error } = await client.from("events").update({ type: "xv" }).eq("id", eventId);
      expect(error).not.toBeNull();
    });

    it("la fecha límite debe ser anterior al evento", async () => {
      const client = await signedInClient(env, editorA);
      const bad = await client.from("events").update({ rsvp_deadline_local: `${nextYear}-07-01T00:00` }).eq("id", eventId);
      expect(bad.error).not.toBeNull();
      const good = await client.from("events").update({ rsvp_deadline_local: `${nextYear}-05-15T23:59` }).eq("id", eventId);
      expect(good.error).toBeNull();
    });

    it("plantilla incompatible con el tipo se rechaza; compatible se acepta", async () => {
      const client = await signedInClient(env, editorA);
      const bad = await client.from("events").update({ template_id: "celebration" }).eq("id", eventId);
      expect(bad.error?.message).toBe("TEMPLATE_NOT_COMPATIBLE");
      const good = await client.from("events").update({ template_id: "romantic" }).eq("id", eventId);
      expect(good.error).toBeNull();
    });

    it("el viewer y B no pueden editar (0 filas afectadas)", async () => {
      for (const user of [viewerA, ownerB]) {
        const client = await signedInClient(env, user);
        const { data } = await client.from("events").update({ name: "Hack" }).eq("id", eventId).select("id");
        expect(data ?? []).toEqual([]);
      }
    });

    it("control optimista: actualizar con una versión vieja no afecta filas", async () => {
      const client = await signedInClient(env, editorA);
      const { data } = await client.from("events").update({ name: "Versión vieja" }).eq("id", eventId).eq("version", 1).select("id");
      expect(data).toEqual([]);
    });
  });

  describe("ubicaciones", () => {
    let locationId: string;

    it("el editor agrega una ubicación; B no la ve", async () => {
      const editor = await signedInClient(env, editorA);
      const { data, error } = await editor
        .from("event_locations")
        .insert({ event_id: eventId, name: "Jardín", address: "Av. Siempre Viva 123", maps_url: "https://maps.app.goo.gl/abc" })
        .select("id")
        .single();
      expect(error).toBeNull();
      locationId = data!.id;
      const b = await signedInClient(env, ownerB);
      const { data: seen } = await b.from("event_locations").select("id").eq("event_id", eventId);
      expect(seen).toEqual([]);
    });

    it("enlace de mapas de otro dominio se rechaza en la base", async () => {
      const editor = await signedInClient(env, editorA);
      const { error } = await editor
        .from("event_locations")
        .insert({ event_id: eventId, name: "Malo", address: "Calle Falsa 123", maps_url: "https://evil.example/maps" });
      expect(error).not.toBeNull();
    });

    it("B no puede agregar ni borrar ubicaciones del evento de A", async () => {
      const b = await signedInClient(env, ownerB);
      const insert = await b.from("event_locations").insert({ event_id: eventId, name: "Intruso", address: "Calle 123 abc" });
      expect(insert.error).not.toBeNull();
      const { data } = await b.from("event_locations").delete().eq("id", locationId).select("id");
      expect(data ?? []).toEqual([]);
    });
  });

  describe("estado", () => {
    it("publicar sin habilitación falla con la lista de requisitos", async () => {
      const client = await signedInClient(env, editorA);
      const { error } = await client.from("events").update({ status: "published" }).eq("id", eventId);
      expect(error?.message).toBe("PUBLISH_REQUIREMENTS");
      expect(error?.details).toBe("enablement");
    });

    it("con habilitación (operador) el editor publica, pausa y reanuda; el slug queda bloqueado", async () => {
      await adminClient(env).from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
      const client = await signedInClient(env, editorA);
      for (const status of ["published", "paused", "published"] as const) {
        const { error } = await client.from("events").update({ status }).eq("id", eventId);
        expect(error).toBeNull();
      }
      const { error } = await client.from("events").update({ slug: `otro-${RUN}` }).eq("id", eventId);
      expect(error?.message).toBe("SLUG_LOCKED");
    });

    it("el editor no puede archivar; el owner sí; archivado queda en solo lectura", async () => {
      const editor = await signedInClient(env, editorA);
      const byEditor = await editor.from("events").update({ status: "archived" }).eq("id", eventId);
      expect(byEditor.error?.message).toBe("OWNER_REQUIRED");

      const owner = await signedInClient(env, ownerA);
      const byOwner = await owner.from("events").update({ status: "archived" }).eq("id", eventId);
      expect(byOwner.error).toBeNull();

      const { data } = await owner.from("events").update({ name: "Tras archivar" }).eq("id", eventId).select("id");
      expect(data ?? []).toEqual([]);
      const { data: still } = await owner.from("events").select("status").eq("id", eventId).single();
      expect(still?.status).toBe("archived");
    });

    it("un evento archivado no admite nuevas ubicaciones", async () => {
      const editor = await signedInClient(env, editorA);
      const { error } = await editor.from("event_locations").insert({ event_id: eventId, name: "Tarde", address: "Calle 456 abc" });
      expect(error).not.toBeNull();
    });
  });

  describe("eliminar y purgar (S-09)", () => {
    it("ni el editor ni otra organización pueden eliminar", async () => {
      for (const user of [editorA, viewerA, ownerB]) {
        const client = await signedInClient(env, user);
        const { error } = await client.rpc("soft_delete_event", { p_event_id: eventId });
        expect(error?.message).toBe("OWNER_REQUIRED");
      }
    });

    it("el owner elimina (también archivado) y el evento desaparece para todos", async () => {
      const owner = await signedInClient(env, ownerA);
      const { error } = await owner.rpc("soft_delete_event", { p_event_id: eventId });
      expect(error).toBeNull();
      const { data } = await owner.from("events").select("id").eq("id", eventId);
      expect(data).toEqual([]);
      const { data: locations } = await owner.from("event_locations").select("id").eq("event_id", eventId);
      expect(locations).toEqual([]);
      const again = await owner.rpc("soft_delete_event", { p_event_id: eventId });
      expect(again.error?.message).toBe("NOT_FOUND");
    });

    it("la invitación de un evento publicado deja de existir al eliminarlo", async () => {
      const admin = adminClient(env);
      const publicSlug = `por-eliminar-${RUN}`;
      const id = await createTestEvent(env, {
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "Por eliminar",
        slug: publicSlug,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
        rsvp_deadline_local: `${nextYear}-05-15T23:59`,
        template_id: "elegant",
      });
      await admin.from("event_locations").insert({ event_id: id, name: "Jardín", address: "Calle Ficticia 123" });
      await admin.from("event_enablements").update({ is_enabled: true }).eq("event_id", id);
      const published = await admin.from("events").update({ status: "published" }).eq("id", id);
      expect(published.error).toBeNull();
      const before = await admin.rpc("get_public_invitation", { p_slug: publicSlug });
      expect(before.data).not.toBeNull();

      const owner = await signedInClient(env, ownerA);
      expect((await owner.rpc("soft_delete_event", { p_event_id: id })).error).toBeNull();
      const after = await admin.rpc("get_public_invitation", { p_slug: publicSlug });
      expect(after.data).toBeNull();
    });

    it("la purga respeta los eventos vigentes y los eliminados hace menos de 30 días", async () => {
      const admin = adminClient(env);
      const live = await createTestEvent(env, {
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "Vigente",
        slug: `vigente-${RUN}`,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
      });
      const due = (await listDueEvents(admin)).map((event) => event.id);
      for (const id of [live, eventId]) {
        expect(due).not.toContain(id);
        await expect(purgeEvent(admin, { id, organization_id: ownerA.organizationId })).rejects.toThrow(/no cumple/);
        const { data } = await admin.from("events").select("id").eq("id", id);
        expect(data).toHaveLength(1);
      }
    });

    it("pasados 30 días borra las fotos, el evento y sus datos", async () => {
      const admin = adminClient(env);
      const id = await createTestEvent(env, {
        organization_id: ownerA.organizationId,
        type: "wedding",
        name: "Vencido",
        slug: `vencido-${RUN}`,
        timezone: "America/Mexico_City",
        starts_at_local: `${nextYear}-06-14T18:00`,
      });
      await admin.from("event_locations").insert({ event_id: id, name: "Jardín", address: "Calle Ficticia 123" });
      const prefix = `org/${ownerA.organizationId}/event/${id}`;
      const upload = await admin.storage
        .from("event-media")
        .upload(`${prefix}/${crypto.randomUUID()}-800.webp`, new Blob(["prueba"], { type: "image/webp" }), {
          contentType: "image/webp",
        });
      expect(upload.error).toBeNull();
      const longAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
      expect((await admin.from("events").update({ deleted_at: longAgo }).eq("id", id)).error).toBeNull();

      const event = (await listDueEvents(admin)).find((row) => row.id === id);
      expect(event).toBeDefined();
      expect(await purgeEvent(admin, event!)).toEqual({ files: 1 });

      const { data: rows } = await admin.from("events").select("id").eq("id", id);
      expect(rows).toEqual([]);
      const { data: locations } = await admin.from("event_locations").select("id").eq("event_id", id);
      expect(locations).toEqual([]);
      const { data: files } = await admin.storage.from("event-media").list(prefix);
      expect(files).toEqual([]);
    });
  });
});
