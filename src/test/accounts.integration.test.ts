import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

/**
 * Autenticación, autorización y aislamiento contra Supabase REAL (proyecto dev),
 * a través de la API de datos (PostgREST) con la clave publishable: el mismo
 * camino que usa la aplicación. Ver docs/architecture/accounts.md §6.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
if ("skip" in config) console.warn(`[integración] Omitida: ${config.skip}`);

describeIf("cuentas y organizaciones (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let ownerA: TestUser;
  let editorA: TestUser;
  let ownerB: TestUser;
  let unconfirmed: TestUser;

  beforeAll(async () => {
    ownerA = await createTestUser(env, "owner-a", { organizationName: "Org Prueba A" });
    users.push(ownerA);
    editorA = await createTestUser(env, "editor-a");
    users.push(editorA);
    ownerB = await createTestUser(env, "owner-b");
    users.push(ownerB);
    unconfirmed = await createTestUser(env, "sin-confirmar", { confirmed: false });
    users.push(unconfirmed);

    // editorA se une a la organización de A como editor (operación administrativa de prueba).
    const { error } = await adminClient(env)
      .from("organization_members")
      .insert({ organization_id: ownerA.organizationId, user_id: editorA.id, role: "editor" });
    if (error) throw error;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users);
  });

  describe("autenticación", () => {
    it("el registro crea perfil, organización con el nombre elegido y membresía owner", async () => {
      const client = await signedInClient(env, ownerA);
      const { data } = await client
        .from("organization_members")
        .select("role, organizations!inner(name)")
        .eq("user_id", ownerA.id);
      expect(data).toEqual([{ role: "owner", organizations: { name: "Org Prueba A" } }]);
    });

    it("contraseña incorrecta: error genérico invalid_credentials", async () => {
      const { error } = await anonClient(env).auth.signInWithPassword({
        email: ownerA.email,
        password: "incorrecta-123",
      });
      expect(error?.code).toBe("invalid_credentials");
    });

    it("correo inexistente: el MISMO error (no revela cuentas)", async () => {
      const { error } = await anonClient(env).auth.signInWithPassword({
        email: "no-existe.zz@example.test",
        password: "incorrecta-123",
      });
      expect(error?.code).toBe("invalid_credentials");
    });

    it("cuenta sin confirmar no puede iniciar sesión", async () => {
      const { error } = await anonClient(env).auth.signInWithPassword({
        email: unconfirmed.email,
        password: unconfirmed.password,
      });
      expect(error?.code).toBe("email_not_confirmed");
    });

    it("getClaims devuelve el usuario de la sesión", async () => {
      const client = await signedInClient(env, ownerA);
      const { data } = await client.auth.getClaims();
      expect(data?.claims.sub).toBe(ownerA.id);
    });

    it("tras cerrar sesión no hay acceso a datos", async () => {
      // Sesión propia: cerrarla no debe afectar a la sesión compartida de las demás pruebas.
      const client = await freshSignedInClient(env, ownerA);
      await client.auth.signOut({ scope: "local" });
      const { data, error } = await client.from("organizations").select("id");
      expect(error ?? data?.length === 0).toBeTruthy();
    });
  });

  describe("aislamiento entre organizaciones", () => {
    it("cada usuario solo ve sus organizaciones", async () => {
      const a = await signedInClient(env, ownerA);
      const b = await signedInClient(env, ownerB);
      const { data: orgsA } = await a.from("organizations").select("id");
      const { data: orgsB } = await b.from("organizations").select("id");
      expect(orgsA?.map((o) => o.id)).toEqual([ownerA.organizationId]);
      expect(orgsB?.map((o) => o.id)).toEqual([ownerB.organizationId]);
    });

    it("B no puede leer la organización de A aunque conozca su id", async () => {
      const b = await signedInClient(env, ownerB);
      const { data } = await b.from("organizations").select("id").eq("id", ownerA.organizationId);
      expect(data).toEqual([]);
    });

    it("B no puede renombrar la organización de A", async () => {
      const b = await signedInClient(env, ownerB);
      const { data } = await b
        .from("organizations")
        .update({ name: "Hackeada" })
        .eq("id", ownerA.organizationId)
        .select("id");
      expect(data ?? []).toEqual([]);
      const { data: org } = await adminClient(env)
        .from("organizations")
        .select("name")
        .eq("id", ownerA.organizationId)
        .single();
      expect(org?.name).toBe("Org Prueba A");
    });

    it("B no puede ver miembros ni perfiles de A", async () => {
      const b = await signedInClient(env, ownerB);
      const { data: members } = await b
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", ownerA.organizationId);
      const { data: profile } = await b.from("profiles").select("id").eq("id", ownerA.id);
      expect(members).toEqual([]);
      expect(profile).toEqual([]);
    });

    it("B no puede unirse a la organización de A insertando una membresía", async () => {
      const b = await signedInClient(env, ownerB);
      const { error } = await b
        .from("organization_members")
        .insert({ organization_id: ownerA.organizationId, user_id: ownerB.id, role: "owner" });
      expect(error).not.toBeNull();
    });

    it("B no puede cambiar su última organización a la de A", async () => {
      const b = await signedInClient(env, ownerB);
      const { error } = await b
        .from("profiles")
        .update({ last_organization_id: ownerA.organizationId })
        .eq("id", ownerB.id);
      expect(error).not.toBeNull();
    });
  });

  describe("permisos por rol", () => {
    it("el editor ve la organización y a sus miembros", async () => {
      const editor = await signedInClient(env, editorA);
      const { data } = await editor
        .from("organization_members")
        .select("user_id")
        .eq("organization_id", ownerA.organizationId);
      expect(data?.map((row) => row.user_id).sort()).toEqual([editorA.id, ownerA.id].sort());
    });

    it("el editor NO puede renombrar la organización (solo owner)", async () => {
      const editor = await signedInClient(env, editorA);
      const { data } = await editor
        .from("organizations")
        .update({ name: "Por editor" })
        .eq("id", ownerA.organizationId)
        .select("id");
      expect(data ?? []).toEqual([]);
    });

    it("el editor NO puede ascenderse a owner", async () => {
      const editor = await signedInClient(env, editorA);
      const { data } = await editor
        .from("organization_members")
        .update({ role: "owner" })
        .eq("organization_id", ownerA.organizationId)
        .eq("user_id", editorA.id)
        .select("role");
      expect(data ?? []).toEqual([]);
    });

    it("el owner sí puede renombrar su organización", async () => {
      const owner = await signedInClient(env, ownerA);
      const { data } = await owner
        .from("organizations")
        .update({ name: "Org Prueba A" })
        .eq("id", ownerA.organizationId)
        .select("id");
      expect(data).toEqual([{ id: ownerA.organizationId }]);
    });

    it("el último owner no puede abandonar su organización", async () => {
      const owner = await signedInClient(env, ownerA);
      const { error } = await owner
        .from("organization_members")
        .delete()
        .eq("organization_id", ownerA.organizationId)
        .eq("user_id", ownerA.id);
      expect(error?.message).toBe("LAST_OWNER");
    });
  });

  describe("perfil", () => {
    it("cada usuario edita su nombre pero no su correo", async () => {
      const client = await signedInClient(env, ownerB);
      const { error: nameError } = await client
        .from("profiles")
        .update({ full_name: "Prueba B Editada" })
        .eq("id", ownerB.id);
      expect(nameError).toBeNull();
      const { error: emailError } = await client
        .from("profiles")
        .update({ email: "otro@example.test" })
        .eq("id", ownerB.id);
      expect(emailError).not.toBeNull();
    });

    it("no puede editar el perfil de otro usuario", async () => {
      const client = await signedInClient(env, ownerB);
      const { data } = await client
        .from("profiles")
        .update({ full_name: "Intruso" })
        .eq("id", ownerA.id)
        .select("id");
      expect(data ?? []).toEqual([]);
    });
  });

  describe("organización inicial", () => {
    it("no permite crear otra organización si ya pertenece a una", async () => {
      const client = await signedInClient(env, ownerB);
      const { error } = await client.rpc("create_initial_organization", { p_name: "Otra" });
      expect(error?.message).toBe("ORGANIZATION_EXISTS");
    });
  });

  describe("visitante sin sesión (rol anon)", () => {
    it.each(["organizations", "organization_members", "profiles", "templates"] as const)(
      "no puede leer %s",
      async (table) => {
        // anon no tiene privilegios: PostgREST responde "permission denied".
        const { error } = await anonClient(env).from(table).select("*").limit(1);
        expect(error).not.toBeNull();
      },
    );
  });
});
