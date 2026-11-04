import { type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Database } from "@/lib/supabase/database.types";
import {
  adminClient,
  anonClient,
  createTestUser,
  deleteTestUsers,
  freshSignedInClient,
  readTestEnv,
  signedInClient,
  type TestEnv,
  type TestUser,
} from "./supabase-test-env";
import { totp } from "./totp";

/**
 * Superadministrador contra Supabase REAL (migración 0017, ADR-032):
 * sin MFA no tiene acceso; con MFA (aal2) accede a todo y sus escrituras en
 * organizaciones ajenas quedan en la bitácora, que nadie más puede leer.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

describeIf("superadministrador (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let superadmin: TestUser;
  let client: TestUser;
  let eventId: string;
  let groupId: string;
  let aal1: SupabaseClient<Database>;
  let aal2: SupabaseClient<Database>;

  beforeAll(async () => {
    superadmin = await createTestUser(env, "sa-admin");
    client = await createTestUser(env, "sa-cliente");
    users.push(superadmin, client);
    const { error: grantError } = await adminClient(env).from("platform_operators").insert({ user_id: superadmin.id, note: "prueba" });
    if (grantError) throw grantError;

    const owner = await signedInClient(env, client);
    const event = await owner
      .from("events")
      .insert({ organization_id: client.organizationId, type: "wedding", name: "Boda cliente", slug: `sa-${RUN}`, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` })
      .select("id")
      .single();
    if (event.error) throw event.error;
    eventId = event.data.id;
    const group = await owner.from("guest_groups").insert({ event_id: eventId, name: "Familia Cliente", passes: 2, internal_notes: "nota privada" }).select("id").single();
    if (group.error) throw group.error;
    groupId = group.data.id;
    await owner.from("guests").insert({ group_id: groupId, event_id: eventId, full_name: "Invitada Privada" });
    await owner.from("gift_bank_accounts").insert({ event_id: eventId, holder_name: "Titular Privado", bank_name: "Banco", account_number: "12345678" });

    aal1 = await freshSignedInClient(env, superadmin);
    aal2 = await freshSignedInClient(env, superadmin);
    const enrolled = await aal2.auth.mfa.enroll({ factorType: "totp", friendlyName: `prueba ${RUN}` });
    if (enrolled.error) throw enrolled.error;
    const verified = await aal2.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
    if (verified.error) throw verified.error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  it("get_my_platform_role refleja rol y MFA de la sesión", async () => {
    expect((await aal1.rpc("get_my_platform_role")).data).toEqual({ isAdmin: true, mfa: false });
    expect((await aal2.rpc("get_my_platform_role")).data).toEqual({ isAdmin: true, mfa: true });
    expect((await (await signedInClient(env, client)).rpc("get_my_platform_role")).data).toEqual({ isAdmin: false, mfa: false });
  });

  it("sin MFA (aal1) el superadmin no ve nada de otras organizaciones", async () => {
    expect((await aal1.from("guests").select("id").eq("event_id", eventId)).data).toEqual([]);
    expect((await aal1.from("organizations").select("id").eq("id", client.organizationId)).data).toEqual([]);
    expect((await aal1.rpc("admin_overview")).error?.message).toBe("NOT_FOUND");
  });

  it("con MFA (aal2) accede a todo, incluidos datos privados", async () => {
    const group = await aal2.from("guest_groups").select("internal_notes, guests(full_name)").eq("id", groupId).single();
    expect(group.data?.internal_notes).toBe("nota privada");
    expect(group.data?.guests).toEqual([{ full_name: "Invitada Privada" }]);
    const bank = await aal2.from("gift_bank_accounts").select("holder_name").eq("event_id", eventId);
    expect(bank.data).toEqual([{ holder_name: "Titular Privado" }]);
    const overview = await aal2.rpc("admin_overview");
    expect(overview.error).toBeNull();
    expect((overview.data as { organizations: number }).organizations).toBeGreaterThanOrEqual(2);
  });

  it("búsquedas del panel", async () => {
    const orgs = await aal2.rpc("admin_search_organizations", { p_query: `sa-${RUN}` });
    expect(orgs.data?.map((row) => row.id)).toEqual([client.organizationId]);
    const people = await aal2.rpc("admin_search_users", { p_query: client.email });
    expect(people.data?.[0]?.organizations).toEqual([expect.objectContaining({ id: client.organizationId, role: "owner" })]);
    expect((await (await signedInClient(env, client)).rpc("admin_search_users", { p_query: "" })).error?.message).toBe("NOT_FOUND");
  });

  it("sus escrituras en organizaciones ajenas quedan en la bitácora (sin valores)", async () => {
    const update = await aal2.from("guests").update({ full_name: "Invitada Corregida" }).eq("event_id", eventId).select("id");
    expect(update.data).toHaveLength(1);
    const log = await aal2
      .from("platform_audit_log")
      .select("actor_id, action, organization_id, entity, details")
      .eq("organization_id", client.organizationId)
      .eq("action", "write.update")
      .order("id", { ascending: false })
      .limit(1)
      .single();
    expect(log.data).toEqual({ actor_id: superadmin.id, action: "write.update", organization_id: client.organizationId, entity: "guests", details: { columns: ["full_name"] } });
    expect(JSON.stringify(log.data)).not.toContain("Corregida");
  });

  it("las escrituras del propio cliente no se auditan", async () => {
    const before = (await aal2.from("platform_audit_log").select("id", { count: "exact", head: true }).eq("organization_id", client.organizationId)).count ?? 0;
    await (await signedInClient(env, client)).from("guest_groups").update({ label: "Novia" }).eq("id", groupId);
    const after = (await aal2.from("platform_audit_log").select("id", { count: "exact", head: true }).eq("organization_id", client.organizationId)).count ?? 0;
    expect(after).toBe(before);
  });

  it("lecturas sensibles registradas por el servidor; nadie más escribe ni lee la bitácora", async () => {
    expect((await aal2.rpc("log_platform_access", { p_action: "support.view_guests", p_organization_id: client.organizationId })).error).toBeNull();
    const owner = await signedInClient(env, client);
    expect((await owner.rpc("log_platform_access", { p_action: "support.open", p_organization_id: client.organizationId })).error?.message).toBe("NOT_FOUND");
    expect((await owner.from("platform_audit_log").select("id")).data).toEqual([]);
    expect((await anonClient(env).from("platform_audit_log").select("id")).error).not.toBeNull();
    expect((await aal2.from("platform_audit_log").delete().eq("organization_id", client.organizationId).select("id")).data ?? []).toEqual([]);
  });

  it("nadie se otorga el rol desde la API", async () => {
    const owner = await signedInClient(env, client);
    expect((await owner.from("platform_operators").insert({ user_id: client.id })).error).not.toBeNull();
    expect((await aal2.from("platform_operators").insert({ user_id: client.id })).error).not.toBeNull();
  });

  it("las reglas de negocio siguen aplicando al superadmin", async () => {
    const extra = await aal2.from("guests").insert([
      { group_id: groupId, event_id: eventId, full_name: "Persona Dos" },
      { group_id: groupId, event_id: eventId, full_name: "Persona Tres" },
    ]);
    expect(extra.error?.message).toBe("NAMED_EXCEEDS_PASSES");
  });
});
