import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
 * Confirmación de asistencia contra Supabase REAL (migración 0019): flujo del
 * invitado, reglas, idempotencia, concurrencia básica, organizador, aperturas,
 * límite de frecuencia y consistencia del dashboard.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

type Summary = { passes: number; attending: number; declined: number; pending: number; companions: number; duplicate?: boolean };

describeIf("confirmación de asistencia (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let stranger: TestUser;
  let eventId: string;
  let group: { id: string; access_token: string };
  let single: { id: string; access_token: string };
  let roberto: string;
  let lucia: string;
  let ana: string;

  const service = () => adminClient(env);
  const submit = async (token: string, payload: object, submissionId: string = crypto.randomUUID()) => {
    const { data, error } = await service().rpc("submit_group_rsvp", { p_token: token, p_payload: payload as never, p_submission_id: submissionId });
    return { data: data as Summary | null, error };
  };
  const both = (a: string, b: string, companions: object[] = []) => ({
    responses: [
      { guestId: roberto, status: a },
      { guestId: lucia, status: b },
    ],
    companions,
  });

  beforeAll(async () => {
    owner = await createTestUser(env, "rsvp-owner");
    stranger = await createTestUser(env, "rsvp-otro");
    users.push(owner, stranger);
    eventId = await createTestEvent(env, {
      organization_id: owner.organizationId,
      type: "wedding",
      name: "Boda RSVP",
      slug: `rsvp-${RUN}`,
      timezone: "America/Mexico_City",
      starts_at_local: `${nextYear}-06-14T18:00`,
      rsvp_deadline_local: `${nextYear}-05-15T23:59`,
      template_id: "romantic",
      rsvp_ask_message: true,
      rsvp_ask_dietary: true,
    });
    const own = await signedInClient(env, owner);
    await own.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle 123 abc" });
    await service().from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const g = await own.from("guest_groups").insert({ event_id: eventId, name: "Familia RSVP", passes: 4, label: "Novia", internal_notes: "PRIVADO" }).select("id, access_token").single();
    const s = await own.from("guest_groups").insert({ event_id: eventId, name: "Ana Sola", passes: 1 }).select("id, access_token").single();
    if (g.error || s.error) throw g.error ?? s.error;
    group = g.data;
    single = s.data;
    const inserted = await own
      .from("guests")
      .insert([
        { group_id: group.id, event_id: eventId, full_name: "Roberto Hernández", sort_order: 0 },
        { group_id: group.id, event_id: eventId, full_name: "Lucía López", sort_order: 1 },
        { group_id: single.id, event_id: eventId, full_name: "Ana Sola", sort_order: 0 },
      ])
      .select("id, full_name");
    if (inserted.error) throw inserted.error;
    roberto = inserted.data.find((row) => row.full_name === "Roberto Hernández")!.id;
    lucia = inserted.data.find((row) => row.full_name === "Lucía López")!.id;
    ana = inserted.data.find((row) => row.full_name === "Ana Sola")!.id;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("antes de publicar el enlace no confirma", async () => {
    expect((await submit(group.access_token, both("attending", "attending"))).error?.message).toBe("NOT_FOUND");
    const { error } = await (await signedInClient(env, owner)).rpc("publish_invitation", { p_event_id: eventId });
    expect(error).toBeNull();
  });

  it("solo el servidor (service_role) puede confirmar, registrar aperturas y usar el límite", async () => {
    const own = await signedInClient(env, owner);
    expect((await anonClient(env).rpc("submit_group_rsvp", { p_token: group.access_token, p_payload: {} as never, p_submission_id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await own.rpc("submit_group_rsvp", { p_token: group.access_token, p_payload: {} as never, p_submission_id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await own.rpc("register_invitation_open", { p_token: group.access_token })).error).not.toBeNull();
    expect((await anonClient(env).rpc("check_rate_limit", { p_key: "x".repeat(20), p_max: 1, p_window_seconds: 60 })).error).not.toBeNull();
  });

  it("el enlace muestra solo su grupo, sin datos privados", async () => {
    const { data } = await service().rpc("get_group_invitation", { p_token: group.access_token });
    const text = JSON.stringify(data);
    expect(text).not.toMatch(/PRIVADO|Novia|Ana Sola/);
    expect((data as { rsvp: { askMessage: boolean; closed: boolean } }).rsvp).toMatchObject({ askMessage: true, closed: false });
  });

  it("casos límite: incompleto, pendiente, ajeno, exceso de pases, nombres y token inválido", async () => {
    expect((await submit(group.access_token, { responses: [{ guestId: roberto, status: "attending" }], companions: [] })).error?.message).toBe("RSVP_INCOMPLETE");
    expect((await submit(group.access_token, both("attending", "pending"))).error?.message).toBe("RSVP_INCOMPLETE");
    expect((await submit(group.access_token, { responses: [{ guestId: roberto, status: "attending" }, { guestId: ana, status: "attending" }], companions: [] })).error?.message).toBe("NOT_FOUND");
    expect((await submit(group.access_token, both("attending", "attending", [{ fullName: "Uno Uno" }, { fullName: "Dos Dos" }, { fullName: "Tres Tres" }]))).error?.message).toBe("PASSES_EXCEEDED");
    expect((await submit(group.access_token, both("attending", "attending", [{ fullName: "X" }]))).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit("Z".repeat(24), both("attending", "attending"))).error?.message).toBe("NOT_FOUND");
  });

  it("confirmación válida registra estado, fecha, origen, restricciones y mensaje; un reintento no duplica", async () => {
    const id = crypto.randomUUID();
    const payload = {
      responses: [
        { guestId: roberto, status: "attending", dietaryNotes: "Vegetariano" },
        { guestId: lucia, status: "attending" },
      ],
      companions: [{ fullName: "Diego Acompañante", dietaryNotes: "Sin gluten" }],
      message: "¡Ahí estaremos!",
    };
    const first = await submit(group.access_token, payload, id);
    expect(first.error).toBeNull();
    expect(first.data).toMatchObject({ attending: 3, companions: 1, duplicate: false });
    const retry = await submit(group.access_token, payload, id);
    expect(retry.data).toMatchObject({ attending: 3, duplicate: true });

    const history = await service().from("rsvp_responses").select("id").eq("group_id", group.id);
    expect(history.data).toHaveLength(1);
    const guest = await service().from("guests").select("rsvp_status, response_source, responded_at, dietary_notes").eq("id", roberto).single();
    expect(guest.data).toMatchObject({ rsvp_status: "attending", response_source: "guest", dietary_notes: "Vegetariano" });
    expect(guest.data?.responded_at).not.toBeNull();
  });

  it("concurrencia: dos envíos simultáneos del mismo grupo se serializan (gana el último, ambos en el historial)", async () => {
    const [a, b] = await Promise.all([
      submit(group.access_token, both("attending", "declined", [{ fullName: "Acompañante A" }, { fullName: "Acompañante B" }])),
      submit(group.access_token, both("declined", "attending", [{ fullName: "Acompañante C" }])),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const companions = await service().from("guests").select("full_name").eq("group_id", group.id).eq("kind", "companion");
    const names = companions.data!.map((row) => row.full_name).sort();
    // Nunca una mezcla de ambos envíos ni más asistentes que pases.
    expect([["Acompañante A", "Acompañante B"], ["Acompañante C"]]).toContainEqual(names);
    const summary = await service().from("guest_group_summary").select("attending_total, passes").eq("id", group.id).single();
    expect(summary.data!.attending_total!).toBeLessThanOrEqual(summary.data!.passes!);
    const history = await service().from("rsvp_responses").select("id").eq("group_id", group.id);
    expect(history.data).toHaveLength(3);
  });

  it("concurrencia: el mismo envío repetido en paralelo se registra una sola vez", async () => {
    const id = crypto.randomUUID();
    const payload = { responses: [{ guestId: ana, status: "attending" }], companions: [] };
    const results = await Promise.all([submit(single.access_token, payload, id), submit(single.access_token, payload, id)]);
    expect(results.every((result) => result.error === null)).toBe(true);
    expect(results.filter((result) => result.data?.duplicate).length).toBe(1);
    const history = await service().from("rsvp_responses").select("id").eq("group_id", single.id);
    expect(history.data).toHaveLength(1);
  });

  it("modificar la respuesta antes de la fecha límite; después se bloquea al invitado", async () => {
    const changed = await submit(group.access_token, both("declined", "declined"));
    expect(changed.data).toMatchObject({ attending: 0, companions: 0 });
    await service().from("events").update({ rsvp_deadline_local: `${new Date().getFullYear() - 1}-01-01T00:00` }).eq("id", eventId);
    expect((await submit(group.access_token, both("attending", "attending"))).error?.message).toBe("RSVP_CLOSED");
    const { data } = await service().rpc("get_group_invitation", { p_token: group.access_token });
    expect((data as { rsvp: { closed: boolean } }).rsvp.closed).toBe(true);
  });

  it("el organizador registra respuestas después de la fecha límite; otra organización no", async () => {
    const own = await signedInClient(env, owner);
    const { data, error } = await own.rpc("set_group_rsvp", {
      p_group_id: group.id,
      p_payload: { responses: [{ guestId: roberto, status: "attending" }, { guestId: lucia, status: "pending" }], companions: [{ fullName: "Por Teléfono" }] } as never,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ attending: 2, pending: 1 });
    const last = await service().from("rsvp_responses").select("source, submitted_by").eq("group_id", group.id).order("created_at", { ascending: false }).limit(1).single();
    expect(last.data).toEqual({ source: "organizer", submitted_by: owner.id });
    const other = await (await signedInClient(env, stranger)).rpc("set_group_rsvp", { p_group_id: group.id, p_payload: { responses: [], companions: [] } as never });
    expect(other.error?.message).toBe("NOT_FOUND");
  });

  it("aperturas y límite de frecuencia", async () => {
    await service().rpc("register_invitation_open", { p_token: single.access_token });
    await service().rpc("register_invitation_open", { p_token: single.access_token });
    const opened = await service().from("guest_groups").select("open_count, first_opened_at").eq("id", single.id).single();
    expect(opened.data?.open_count).toBe(2);
    expect(opened.data?.first_opened_at).not.toBeNull();
    const key = `prueba-${RUN}-${crypto.randomUUID()}`;
    const hits = [];
    for (let i = 0; i < 4; i += 1) hits.push((await service().rpc("check_rate_limit", { p_key: key, p_max: 3, p_window_seconds: 60 })).data);
    expect(hits).toEqual([true, true, true, false]);
  });

  it("dashboard: los totales coinciden con la suma de la lista (F-16)", async () => {
    const own = await signedInClient(env, owner);
    const stats = await own.from("event_stats").select("*").eq("event_id", eventId).single();
    const list = await own.from("guest_group_summary").select("passes, attending_total, named_declined, named_pending, rsvp_state").eq("event_id", eventId);
    const sum = (key: "passes" | "attending_total" | "named_declined" | "named_pending") => list.data!.reduce((total, row) => total + Number(row[key] ?? 0), 0);
    expect(Number(stats.data!.passes_total)).toBe(sum("passes"));
    expect(Number(stats.data!.people_attending)).toBe(sum("attending_total"));
    expect(Number(stats.data!.people_declined)).toBe(sum("named_declined"));
    expect(Number(stats.data!.people_pending)).toBe(sum("named_pending"));
    expect(Number(stats.data!.groups_opened)).toBe(1);
  });
});
