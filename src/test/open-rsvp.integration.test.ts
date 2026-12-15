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
 * Confirmación abierta contra Supabase REAL (migración 0020, F-13): solicitud
 * pública, configuración en vivo, validaciones, idempotencia, tope, permisos y
 * revisión (grupo nuevo, vincular a grupo existente, rechazar).
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("confirmación abierta (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  let eventId: string;
  const slug = `abierta-${RUN}`;
  let family: { id: string };

  const service = () => adminClient(env);
  const submit = (payload: object, submissionId: string = crypto.randomUUID(), eventSlug = slug) =>
    service().rpc("submit_open_rsvp", { p_slug: eventSlug, p_payload: payload as never, p_submission_id: submissionId });
  const valid = { fullName: "Carlos Méndez", attending: true, attendees: 2, companions: ["Rosa Ruiz"], phone: "+525512345678", message: "¡Felicidades!" };
  const pendingOf = async (name: string) => {
    const { data } = await service().from("open_rsvp_submissions").select("id, status, resulting_group_id").eq("event_id", eventId).eq("full_name", name).single();
    return data!;
  };
  const review = async (user: TestUser, submissionId: string, decision: string, target: string | null = null) =>
    (await signedInClient(env, user)).rpc("review_open_rsvp", { p_submission_id: submissionId, p_decision: decision, ...(target ? { p_target_group_id: target } : {}) });

  beforeAll(async () => {
    owner = await createTestUser(env, "abierta-owner");
    viewer = await createTestUser(env, "abierta-viewer");
    stranger = await createTestUser(env, "abierta-otro");
    users.push(owner, viewer, stranger);
    await service().from("organization_members").insert({ organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" });
    eventId = await createTestEvent(env, {
      organization_id: owner.organizationId,
      type: "wedding",
      name: "Boda abierta",
      slug,
      timezone: "America/Mexico_City",
      starts_at_local: `${nextYear}-06-14T18:00`,
      rsvp_deadline_local: `${nextYear}-05-15T23:59`,
      template_id: "romantic",
      rsvp_ask_message: true,
    });
    const own = await signedInClient(env, owner);
    await own.from("event_locations").insert({ event_id: eventId, name: "Jardín", address: "Calle 123 abc" });
    await service().from("event_enablements").update({ is_enabled: true }).eq("event_id", eventId);
    const g = await own.from("guest_groups").insert({ event_id: eventId, name: "Familia Méndez", passes: 4 }).select("id").single();
    if (g.error) throw g.error;
    family = g.data;
    const guests = await own.from("guests").insert([
      { group_id: family.id, event_id: eventId, full_name: "Carlos Mendez", sort_order: 0 },
      { group_id: family.id, event_id: eventId, full_name: "Laura Méndez", sort_order: 1 },
    ]);
    if (guests.error) throw guests.error;
    const published = await own.rpc("publish_invitation", { p_event_id: eventId });
    if (published.error) throw published.error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("solo el servidor envía solicitudes; desactivada por defecto (RN-58)", async () => {
    expect((await anonClient(env).rpc("submit_open_rsvp", { p_slug: slug, p_payload: valid as never, p_submission_id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await (await signedInClient(env, owner)).rpc("submit_open_rsvp", { p_slug: slug, p_payload: valid as never, p_submission_id: crypto.randomUUID() })).error).not.toBeNull();
    expect((await submit(valid)).error?.message).toBe("OPEN_RSVP_DISABLED");
    const { data } = await service().rpc("get_public_invitation", { p_slug: slug });
    expect((data as { rsvp: object }).rsvp).toEqual({ openRsvpEnabled: false, maxAttendees: 1, askMessage: true });
  });

  it("al activarla se refleja en vivo, sin marcar cambios sin publicar", async () => {
    const own = await signedInClient(env, owner);
    const { error } = await own.from("events").update({ open_rsvp_enabled: true, open_rsvp_max_attendees: 3 }).eq("id", eventId);
    expect(error).toBeNull();
    const { data } = await service().rpc("get_public_invitation", { p_slug: slug });
    expect((data as { rsvp: object }).rsvp).toEqual({ openRsvpEnabled: true, maxAttendees: 3, askMessage: true });
    const state = await own.rpc("get_publication_state", { p_event_id: eventId });
    expect((state.data as { hasUnpublishedChanges: boolean }).hasUnpublishedChanges).toBe(false);
    // La invitación pública no expone invitados ni solicitudes.
    expect(JSON.stringify(data)).not.toMatch(/Carlos|Laura|Familia Méndez/);
  });

  it("valida nombre, asistentes, acompañantes, teléfono y máximo del evento", async () => {
    expect((await submit({ ...valid, fullName: "X" })).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit({ ...valid, companions: [] })).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit({ ...valid, companions: ["R"] })).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit({ ...valid, phone: "5512345678" })).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit({ ...valid, attendees: 4, companions: ["Uno Uno", "Dos Dos", "Tres Tres"] })).error?.message).toBe("TOO_MANY_ATTENDEES");
    expect((await submit({ ...valid, attending: "sí" })).error?.message).toBe("INVALID_PAYLOAD");
    expect((await submit(valid, crypto.randomUUID(), "no-existe-xyz")).error?.message).toBe("NOT_FOUND");
  });

  it("guarda la solicitud por revisar; un reintento no duplica; no suma confirmados (RN-60)", async () => {
    const id = crypto.randomUUID();
    const first = await submit(valid, id);
    expect(first.error).toBeNull();
    expect(first.data).toEqual({ received: true, duplicate: false });
    expect((await submit(valid, id)).data).toEqual({ received: true, duplicate: true });
    const rows = await service().from("open_rsvp_submissions").select("full_name, attendees, companion_names, phone_e164, message, status").eq("event_id", eventId);
    expect(rows.data).toEqual([
      { full_name: "Carlos Méndez", attendees: 2, companion_names: ["Rosa Ruiz"], phone_e164: "+525512345678", message: "¡Felicidades!", status: "pending_review" },
    ]);
    const stats = await (await signedInClient(env, owner)).from("event_stats").select("people_attending, open_rsvp_pending").eq("event_id", eventId).single();
    expect(stats.data).toMatchObject({ people_attending: 0, open_rsvp_pending: 1 });

    // "No asistirá": siempre una persona, sin acompañantes.
    expect((await submit({ fullName: "Pedro Páramo", attending: false, attendees: 3, companions: [] })).error).toBeNull();
    expect((await submit({ fullName: "Ana Nueva", attending: true, attendees: 1, companions: [] })).error).toBeNull();
    const pedro = await service().from("open_rsvp_submissions").select("attendees, companion_names").eq("event_id", eventId).eq("full_name", "Pedro Páramo").single();
    expect(pedro.data).toEqual({ attendees: 1, companion_names: [] });
  });

  it("revisión: solo owner/editor del evento", async () => {
    const carlos = await pendingOf("Carlos Méndez");
    expect((await review(viewer, carlos.id, "approve")).error?.message).toBe("NOT_FOUND");
    expect((await review(stranger, carlos.id, "approve")).error?.message).toBe("NOT_FOUND");
    expect((await anonClient(env).rpc("review_open_rsvp", { p_submission_id: carlos.id, p_decision: "approve" })).error).not.toBeNull();
    expect((await review(owner, carlos.id, "maybe")).error?.message).toBe("INVALID_PAYLOAD");
    // Ni el viewer ni el owner insertan solicitudes directamente.
    expect((await (await signedInClient(env, owner)).from("open_rsvp_submissions").insert({ event_id: eventId, full_name: "Directo", attendees: 1, attending: true })).error).not.toBeNull();
  });

  it("vincular a un grupo existente: reconoce a la persona sin acentos y agrega acompañantes", async () => {
    const carlos = await pendingOf("Carlos Méndez");
    const { data, error } = await review(owner, carlos.id, "approve", family.id);
    expect(error).toBeNull();
    expect(data).toEqual({ status: "approved", groupId: family.id });
    const guests = await service().from("guests").select("full_name, kind, rsvp_status, response_source").eq("group_id", family.id).order("kind").order("sort_order");
    expect(guests.data).toEqual([
      { full_name: "Carlos Mendez", kind: "named", rsvp_status: "attending", response_source: "open_rsvp" },
      { full_name: "Laura Méndez", kind: "named", rsvp_status: "pending", response_source: null },
      { full_name: "Rosa Ruiz", kind: "companion", rsvp_status: "attending", response_source: "open_rsvp" },
    ]);
    const history = await service().from("rsvp_responses").select("source, attending_count, message").eq("group_id", family.id);
    expect(history.data).toEqual([{ source: "open_rsvp", attending_count: 2, message: "¡Felicidades!" }]);
    expect((await pendingOf("Carlos Méndez")).status).toBe("approved");
    expect((await review(owner, carlos.id, "reject")).error?.message).toBe("ALREADY_REVIEWED");
  });

  it("vincular respeta los pases del grupo", async () => {
    const id = crypto.randomUUID();
    await submit({ fullName: "Grupo Grande", attending: true, attendees: 3, companions: ["Uno Uno", "Dos Dos"] }, id);
    const big = await pendingOf("Grupo Grande");
    // Familia Méndez: 4 pases, 2 asisten (Carlos + Rosa), 2 nominales → agregar 3 asistentes excede.
    expect((await review(owner, big.id, "approve", family.id)).error?.message).toBe("PASSES_EXCEEDED");
    expect((await pendingOf("Grupo Grande")).status).toBe("pending_review");
  });

  it("aprobar como grupo nuevo crea el grupo con sus invitados confirmados", async () => {
    const ana = await pendingOf("Ana Nueva");
    const { data, error } = await review(owner, ana.id, "approve");
    expect(error).toBeNull();
    const groupId = (data as { groupId: string }).groupId;
    const group = await service().from("guest_groups").select("name, passes, source").eq("id", groupId).single();
    expect(group.data).toEqual({ name: "Ana Nueva", passes: 1, source: "open_rsvp" });
    const guests = await service().from("guests").select("full_name, is_primary, rsvp_status").eq("group_id", groupId);
    expect(guests.data).toEqual([{ full_name: "Ana Nueva", is_primary: true, rsvp_status: "attending" }]);
    expect((await pendingOf("Ana Nueva")).resulting_group_id).toBe(groupId);
  });

  it("rechazar no crea grupos; una persona que no asiste queda como 'no asiste'", async () => {
    const before = await service().from("guest_groups").select("id", { count: "exact", head: true }).eq("event_id", eventId);
    const big = await pendingOf("Grupo Grande");
    expect((await review(owner, big.id, "reject")).data).toEqual({ status: "rejected" });
    const after = await service().from("guest_groups").select("id", { count: "exact", head: true }).eq("event_id", eventId);
    expect(after.count).toBe(before.count);

    const pedro = await pendingOf("Pedro Páramo");
    const { data } = await review(owner, pedro.id, "approve");
    const guests = await service().from("guests").select("rsvp_status").eq("group_id", (data as { groupId: string }).groupId);
    expect(guests.data).toEqual([{ rsvp_status: "declined" }]);
  });

  it("fecha límite vencida y confirmación desactivada bloquean nuevas solicitudes", async () => {
    await service().from("events").update({ rsvp_deadline_local: `${nextYear - 2}-01-01T00:00`, starts_at_local: `${nextYear - 2}-02-01T18:00` }).eq("id", eventId);
    expect((await submit({ fullName: "Tarde Tarde", attending: true, attendees: 1, companions: [] })).error?.message).toBe("RSVP_CLOSED");
    await service().from("events").update({ rsvp_deadline_local: `${nextYear}-05-15T23:59`, starts_at_local: `${nextYear}-06-14T18:00`, open_rsvp_enabled: false }).eq("id", eventId);
    expect((await submit({ fullName: "Tarde Tarde", attending: true, attendees: 1, companions: [] })).error?.message).toBe("OPEN_RSVP_DISABLED");
  });
});
