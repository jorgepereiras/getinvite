import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
 * Invitados contra Supabase REAL (migraciones 0004, 0005 y 0016):
 * aislamiento entre organizaciones, grupos y roles; reglas de capacidad;
 * nombres duplicados; invitado principal; mover; enlace por grupo e importación.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

type GroupRow = { id: string; access_token: string };
type GroupInvitation = { group: { name: string; passes: number }; guests: { id: string; fullName: string }[] } | null;

describeIf("invitados (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  let eventId: string;
  let strangerEventId: string;
  let hernandez: GroupRow;
  let lopez: GroupRow;
  let strangerGroup: GroupRow;
  const slug = `invitados-${RUN}`;

  const client = (user: TestUser) => signedInClient(env, user);
  const createGroup = async (user: TestUser, event: string, name: string, passes: number) => {
    const { data, error } = await (await client(user)).from("guest_groups").insert({ event_id: event, name, passes }).select("id, access_token").single();
    if (error) throw error;
    return data as GroupRow;
  };
  const addGuest = async (user: TestUser, group: GroupRow, event: string, fullName: string) =>
    (await client(user)).from("guests").insert({ group_id: group.id, event_id: event, full_name: fullName }).select("id").single();

  beforeAll(async () => {
    owner = await createTestUser(env, "gu-owner");
    viewer = await createTestUser(env, "gu-viewer");
    stranger = await createTestUser(env, "gu-otro");
    users.push(owner, viewer, stranger);
    await adminClient(env).from("organization_members").insert({ organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" });

    const ownerClient = await client(owner);
    const created = await ownerClient
      .from("events")
      .insert({ organization_id: owner.organizationId, type: "wedding", name: "Boda invitados", slug, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` })
      .select("id")
      .single();
    if (created.error) throw created.error;
    eventId = created.data.id;
    const other = await (await client(stranger))
      .from("events")
      .insert({ organization_id: stranger.organizationId, type: "xv", name: "XV ajenos", slug: `ajenos-${RUN}`, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-08-01T19:00` })
      .select("id")
      .single();
    if (other.error) throw other.error;
    strangerEventId = other.data.id;

    hernandez = await createGroup(owner, eventId, "Familia Hernández", 3);
    lopez = await createGroup(owner, eventId, "Familia López", 2);
    strangerGroup = await createGroup(stranger, strangerEventId, "Grupo ajeno", 2);
    await addGuest(owner, hernandez, eventId, "Roberto Hernández");
    await addGuest(owner, hernandez, eventId, "Lucía López");
    await addGuest(owner, lopez, eventId, "Ana López");
    await addGuest(stranger, strangerGroup, strangerEventId, "Persona Ajena");
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  describe("aislamiento", () => {
    it("otra organización no ve, edita ni borra grupos o invitados", async () => {
      const other = await client(stranger);
      expect((await other.from("guest_groups").select("id").eq("event_id", eventId)).data).toEqual([]);
      expect((await other.from("guests").select("id").eq("event_id", eventId)).data).toEqual([]);
      const update = await other.from("guest_groups").update({ name: "Hackeado" }).eq("id", hernandez.id).select("id");
      expect(update.data ?? []).toEqual([]);
      const remove = await other.from("guests").delete().eq("group_id", hernandez.id).select("id");
      expect(remove.data ?? []).toEqual([]);
      const insert = await addGuest(stranger, hernandez, eventId, "Intruso Total");
      expect(insert.error).not.toBeNull();
    });

    it("no se puede colgar un invitado de un grupo de otro evento", async () => {
      const result = await (await client(owner)).from("guests").insert({ group_id: strangerGroup.id, event_id: eventId, full_name: "Cruce Eventos" });
      expect(result.error).not.toBeNull();
    });

    it("el viewer consulta pero no modifica", async () => {
      const view = await client(viewer);
      expect((await view.from("guest_groups").select("id").eq("event_id", eventId)).data).toHaveLength(2);
      expect((await view.from("guest_groups").insert({ event_id: eventId, name: "Viewer", passes: 1 })).error).not.toBeNull();
      const update = await view.from("guest_groups").update({ passes: 5 }).eq("id", hernandez.id).select("id");
      expect(update.data ?? []).toEqual([]);
      expect((await view.rpc("regenerate_group_token", { p_group_id: hernandez.id })).error?.message).toBe("NOT_FOUND");
    });

    it("columnas protegidas: token, estado RSVP y grupo no se escriben directamente", async () => {
      const own = await client(owner);
      expect((await own.from("guest_groups").update({ access_token: "A".repeat(24) } as never).eq("id", hernandez.id)).error).not.toBeNull();
      expect((await own.from("guests").update({ rsvp_status: "attending" } as never).eq("group_id", hernandez.id)).error).not.toBeNull();
      expect((await own.from("guests").update({ group_id: lopez.id } as never).eq("group_id", hernandez.id)).error).not.toBeNull();
    });
  });

  describe("capacidad", () => {
    it("no más invitados con nombre que pases", async () => {
      await addGuest(owner, hernandez, eventId, "Diego Hernández");
      const fourth = await addGuest(owner, hernandez, eventId, "Ana Hernández");
      expect(fourth.error?.message).toBe("NAMED_EXCEEDS_PASSES");
    });

    it("no se reducen los pases por debajo de los invitados del grupo", async () => {
      const { error } = await (await client(owner)).from("guest_groups").update({ passes: 2 }).eq("id", hernandez.id);
      expect(error?.message).toBe("PASSES_BELOW_ASSIGNED");
    });

    it("pases de 1 a 20 por grupo", async () => {
      const own = await client(owner);
      expect((await own.from("guest_groups").insert({ event_id: eventId, name: "Cero", passes: 0 })).error).not.toBeNull();
      expect((await own.from("guest_groups").insert({ event_id: eventId, name: "Veintiuno", passes: 21 })).error).not.toBeNull();
    });

    it("máximo 1000 pases por evento (importación revierte todo)", async () => {
      const own = await client(owner);
      const before = (await own.from("guest_groups").select("id").eq("event_id", eventId)).data!.length;
      const groups = Array.from({ length: 51 }, (_, i) => ({ name: `Grande ${i}`, passes: 20, guests: [] }));
      const { error } = await own.rpc("import_guest_groups", { p_event_id: eventId, p_groups: groups });
      expect(error?.message).toBe("EVENT_PASSES_LIMIT");
      expect((await own.from("guest_groups").select("id").eq("event_id", eventId)).data).toHaveLength(before);
    });
  });

  describe("nombres duplicados y correcciones", () => {
    it("mismo nombre en el mismo grupo: bloqueado (sin acentos/mayúsculas/espacios)", async () => {
      const { error } = await addGuest(owner, lopez, eventId, "  ANA   lopez ");
      expect(error?.message).toBe("DUPLICATE_GUEST_NAME");
    });

    it("mismo nombre en otro grupo: permitido (homónimos)", async () => {
      const { error } = await addGuest(owner, lopez, eventId, "Roberto Hernández");
      expect(error).toBeNull();
    });

    it("corregir el nombre conserva el invitado y su enlace", async () => {
      const own = await client(owner);
      const { data } = await own.from("guests").select("id").eq("group_id", lopez.id).eq("full_name", "Roberto Hernández").single();
      const fix = await own.from("guests").update({ full_name: "Roberto Hernández Ruiz" }).eq("id", data!.id).select("id, full_name").single();
      expect(fix.data?.full_name).toBe("Roberto Hernández Ruiz");
      const token = (await own.from("guest_groups").select("access_token").eq("id", lopez.id).single()).data!.access_token;
      expect(token).toBe(lopez.access_token);
    });

    it("mover a otro grupo: valida capacidad y pertenencia al evento", async () => {
      const own = await client(owner);
      const ana = (await own.from("guests").select("id").eq("group_id", lopez.id).eq("full_name", "Ana López").single()).data!;
      expect((await own.rpc("move_guest", { p_guest_id: ana.id, p_target_group_id: hernandez.id })).error?.message).toBe("NAMED_EXCEEDS_PASSES");
      expect((await own.rpc("move_guest", { p_guest_id: ana.id, p_target_group_id: strangerGroup.id })).error?.message).toBe("NOT_FOUND");
      const extra = await createGroup(owner, eventId, "Familia Extra", 2);
      expect((await own.rpc("move_guest", { p_guest_id: ana.id, p_target_group_id: extra.id })).error).toBeNull();
      expect((await own.from("guests").select("group_id").eq("id", ana.id).single()).data!.group_id).toBe(extra.id);
    });
  });

  describe("invitado principal (opcional, máximo uno)", () => {
    it("marcar, cambiar y quitar", async () => {
      const own = await client(owner);
      const guests = (await own.from("guests").select("id, full_name").eq("group_id", hernandez.id).order("sort_order")).data!;
      expect((await own.rpc("set_primary_guest", { p_group_id: hernandez.id, p_guest_id: guests[0]!.id })).error).toBeNull();
      expect((await own.rpc("set_primary_guest", { p_group_id: hernandez.id, p_guest_id: guests[1]!.id })).error).toBeNull();
      const primaries = (await own.from("guests").select("id").eq("group_id", hernandez.id).eq("is_primary", true)).data!;
      expect(primaries.map((row) => row.id)).toEqual([guests[1]!.id]);
      const second = await own.from("guests").update({ is_primary: true }).eq("id", guests[0]!.id);
      expect(second.error).not.toBeNull();
      expect((await own.rpc("set_primary_guest", { p_group_id: hernandez.id, p_guest_id: null as unknown as string })).error).toBeNull();
      expect((await own.from("guests").select("id").eq("group_id", hernandez.id).eq("is_primary", true)).data).toEqual([]);
    });

    it("otra organización no puede marcarlo", async () => {
      const guest = (await (await client(owner)).from("guests").select("id").eq("group_id", hernandez.id).limit(1).single()).data!;
      const { error } = await (await client(stranger)).rpc("set_primary_guest", { p_group_id: hernandez.id, p_guest_id: guest.id });
      expect(error?.message).toBe("NOT_FOUND");
    });
  });

  describe("enlace personalizado por grupo", () => {
    beforeAll(async () => {
      const own = await client(owner);
      await own.from("events").update({ template_id: "romantic", rsvp_deadline_local: `${nextYear}-05-15T23:59` }).eq("id", eventId);
      await own.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle 123 abc" });
      await adminClient(env).from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
      const { error } = await own.rpc("publish_invitation", { p_event_id: eventId });
      if (error) throw error;
    });

    const byToken = async (token: string) => (await adminClient(env).rpc("get_group_invitation", { p_token: token })).data as GroupInvitation;

    it("cada token devuelve SOLO su grupo", async () => {
      const a = await byToken(hernandez.access_token);
      const b = await byToken(lopez.access_token);
      expect(a?.group.name).toBe("Familia Hernández");
      expect(a?.guests.map((guest) => guest.fullName).sort()).toEqual(["Diego Hernández", "Lucía López", "Roberto Hernández"]);
      expect(b?.group.name).toBe("Familia López");
      const aIds = new Set(a!.guests.map((guest) => guest.id));
      expect(b!.guests.some((guest) => aIds.has(guest.id))).toBe(false);
      expect(JSON.stringify(a)).not.toMatch(/phone_e164|internal_notes|access_token/);
    });

    it("solo service_role puede leer por token", async () => {
      expect((await anonClient(env).rpc("get_group_invitation", { p_token: hernandez.access_token })).error).not.toBeNull();
      expect((await (await client(owner)).rpc("get_group_invitation", { p_token: hernandez.access_token })).error).not.toBeNull();
    });

    it("regenerar invalida el enlace anterior de inmediato", async () => {
      const { data: token, error } = await (await client(owner)).rpc("regenerate_group_token", { p_group_id: hernandez.id });
      expect(error).toBeNull();
      expect(token).toMatch(/^[A-Za-z0-9_-]{24}$/);
      expect(await byToken(hernandez.access_token)).toBeNull();
      expect((await byToken(token as string))?.group.name).toBe("Familia Hernández");
      expect((await (await client(stranger)).rpc("regenerate_group_token", { p_group_id: lopez.id })).error?.message).toBe("NOT_FOUND");
    });

    it("tokens inválidos o de otro evento no exponen nada", async () => {
      expect(await byToken("x".repeat(24))).toBeNull();
      expect(await byToken("' or '1'='1")).toBeNull();
      // El grupo ajeno existe pero su evento no está publicado.
      expect(await byToken(strangerGroup.access_token)).toBeNull();
    });
  });

  describe("importación", () => {
    it("crea grupos e invitados de forma atómica y marca el origen", async () => {
      const own = await client(owner);
      const { data, error } = await own.rpc("import_guest_groups", {
        p_event_id: eventId,
        p_groups: [
          { name: "Familia Pérez", passes: 3, phone: "+525512345678", label: "Novia", guests: [{ fullName: "Juan Pérez", isPrimary: true }, { fullName: "Ana Pérez", isChild: true }] },
          { name: "Carlos Soto", passes: 1, guests: [] },
        ],
      });
      expect(error).toBeNull();
      expect(data).toEqual({ groups: 2, guests: 2 });
      const perez = (await own.from("guest_groups").select("id, source").eq("event_id", eventId).eq("name", "Familia Pérez").single()).data!;
      expect(perez.source).toBe("csv_import");
      const guests = (await own.from("guests").select("full_name, is_child, is_primary").eq("group_id", perez.id).order("sort_order")).data;
      expect(guests).toEqual([
        { full_name: "Juan Pérez", is_child: false, is_primary: true },
        { full_name: "Ana Pérez", is_child: true, is_primary: false },
      ]);
    });

    it("un grupo inválido revierte toda la importación", async () => {
      const own = await client(owner);
      const before = (await own.from("guest_groups").select("id").eq("event_id", eventId)).data!.length;
      const { error } = await own.rpc("import_guest_groups", {
        p_event_id: eventId,
        p_groups: [
          { name: "Grupo Bueno", passes: 2, guests: [{ fullName: "Uno Uno" }] },
          { name: "Grupo Malo", passes: 1, guests: [{ fullName: "Dos Dos" }, { fullName: "Tres Tres" }] },
        ],
      });
      expect(error?.message).toBe("NAMED_EXCEEDS_PASSES");
      expect((await own.from("guest_groups").select("id").eq("event_id", eventId)).data).toHaveLength(before);
    });

    it("viewer y otra organización no importan", async () => {
      const groups = [{ name: "No Permitido", passes: 1, guests: [] }];
      expect((await (await client(viewer)).rpc("import_guest_groups", { p_event_id: eventId, p_groups: groups })).error?.message).toBe("NOT_FOUND");
      expect((await (await client(stranger)).rpc("import_guest_groups", { p_event_id: eventId, p_groups: groups })).error?.message).toBe("NOT_FOUND");
    });
  });
});
