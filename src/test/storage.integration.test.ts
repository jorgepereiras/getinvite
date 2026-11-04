import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_VARIANT_BYTES } from "@/lib/media/image-file";
import { MEDIA_BUCKET, mediaObjectPaths } from "@/lib/media/storage-paths";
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
 * Políticas de Storage del bucket event-media contra Supabase REAL
 * (migraciones 0006, 0014 y 0015): nombres, MIME, tamaño, rutas por
 * organización/evento, roles, inmutabilidad, lectura pública y huérfanos.
 */
const config = readTestEnv();
const describeIf = "env" in config ? describe : describe.skip;
const RUN = Math.random().toString(36).slice(2, 8);
const nextYear = new Date().getFullYear() + 1;

// WebP sin pérdida 1×1 válido (34 bytes) y JPEG mínimo con cabecera SOF.
const WEBP = new Uint8Array([82, 73, 70, 70, 26, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 13, 0, 0, 0, 47, 0, 0, 0, 16, 7, 16, 17, 17, 136, 136, 254, 7, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);

describeIf("Storage event-media (Supabase real)", () => {
  const env = (config as { env: TestEnv }).env;
  const users: TestUser[] = [];
  let owner: TestUser;
  let viewer: TestUser;
  let stranger: TestUser;
  let eventId: string;
  const uploaded: string[] = [];

  const paths = (format: "webp" | "jpeg" = "webp") => mediaObjectPaths(owner.organizationId, eventId, crypto.randomUUID(), format);
  const upload = async (user: TestUser, path: string, body: Uint8Array | Blob, contentType = "image/webp", upsert = false) => {
    const client = await signedInClient(env, user);
    const result = await client.storage.from(MEDIA_BUCKET).upload(path, body, { contentType, upsert });
    if (!result.error) uploaded.push(path);
    return result;
  };
  const exists = async (path: string) => {
    const folder = path.slice(0, path.lastIndexOf("/"));
    const { data } = await adminClient(env).storage.from(MEDIA_BUCKET).list(folder, { search: path.slice(folder.length + 1) });
    return (data ?? []).length > 0;
  };

  beforeAll(async () => {
    owner = await createTestUser(env, "st-owner");
    viewer = await createTestUser(env, "st-viewer");
    stranger = await createTestUser(env, "st-otro");
    users.push(owner, viewer, stranger);
    await adminClient(env).from("organization_members").insert({ organization_id: owner.organizationId, user_id: viewer.id, role: "viewer" });
    const client = await signedInClient(env, owner);
    const { data, error } = await client
      .from("events")
      .insert({ organization_id: owner.organizationId, type: "wedding", name: "Boda storage", slug: `storage-${RUN}`, timezone: "America/Mexico_City", starts_at_local: `${nextYear}-06-14T18:00` })
      .select("id")
      .single();
    if (error) throw error;
    eventId = data.id;
  });

  afterAll(async () => {
    await deleteTestUsers(env, users); // también borra los archivos de sus organizaciones
  });

  it("el editor sube variantes WebP con el nombre esperado y son públicas por URL", async () => {
    const { large } = paths();
    const { error } = await upload(owner, large, WEBP);
    expect(error).toBeNull();
    const publicUrl = anonClient(env).storage.from(MEDIA_BUCKET).getPublicUrl(large).data.publicUrl;
    const response = await fetch(publicUrl);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
  });

  it("acepta el respaldo JPEG (.jpg + image/jpeg)", async () => {
    const { small } = paths("jpeg");
    expect((await upload(owner, small, JPEG, "image/jpeg")).error).toBeNull();
  });

  it("rechaza nombres fuera del patrón {uuid}-(1600|800).(webp|jpg)", async () => {
    const base = `org/${owner.organizationId}/event/${eventId}/`;
    for (const name of ["foto.webp", `${crypto.randomUUID()}.webp`, `${crypto.randomUUID()}-1200.webp`, `${crypto.randomUUID()}-1600.png`, `x/${crypto.randomUUID()}-800.webp`]) {
      expect((await upload(owner, base + name, WEBP)).error, name).not.toBeNull();
    }
  });

  it("rechaza tipos MIME no permitidos aunque el nombre sea válido", async () => {
    for (const type of ["image/png", "image/svg+xml", "text/html", "application/octet-stream"]) {
      expect((await upload(owner, paths().large, WEBP, type)).error, type).not.toBeNull();
    }
  });

  it("rechaza archivos de más de 2 MB", async () => {
    const big = new Uint8Array(MAX_VARIANT_BYTES + 1024);
    big.set(WEBP);
    expect((await upload(owner, paths().large, big)).error).not.toBeNull();
  });

  it("otra organización y el viewer no pueden subir a la ruta del evento", async () => {
    expect((await upload(stranger, paths().large, WEBP)).error).not.toBeNull();
    expect((await upload(viewer, paths().large, WEBP)).error).not.toBeNull();
    // Ruta con la organización del usuario ajeno pero el evento de otro: tampoco.
    const forged = mediaObjectPaths(stranger.organizationId, eventId, crypto.randomUUID(), "webp").large;
    expect((await upload(stranger, forged, WEBP)).error).not.toBeNull();
  });

  it("los archivos son inmutables: no se pueden sobrescribir", async () => {
    const { large } = paths();
    expect((await upload(owner, large, WEBP)).error).toBeNull();
    expect((await upload(owner, large, WEBP, "image/webp", true)).error).not.toBeNull();
  });

  it("solo quien puede editar el evento elimina sus archivos", async () => {
    const { large } = paths();
    await upload(owner, large, WEBP);
    for (const user of [stranger, viewer]) {
      const client = await signedInClient(env, user);
      await client.storage.from(MEDIA_BUCKET).remove([large]);
      expect(await exists(large)).toBe(true);
    }
    const ownerClient = await signedInClient(env, owner);
    const { error } = await ownerClient.storage.from(MEDIA_BUCKET).remove([large]);
    expect(error).toBeNull();
    expect(await exists(large)).toBe(false);
  });

  it("anónimos y usuarios ajenos no pueden listar el contenido del evento", async () => {
    const folder = `org/${owner.organizationId}/event/${eventId}`;
    const anon = await anonClient(env).storage.from(MEDIA_BUCKET).list(folder);
    expect(anon.data ?? []).toHaveLength(0);
    const other = await (await signedInClient(env, stranger)).storage.from(MEDIA_BUCKET).list(folder);
    expect(other.data ?? []).toHaveLength(0);
    const own = await (await signedInClient(env, owner)).storage.from(MEDIA_BUCKET).list(folder);
    expect((own.data ?? []).length).toBeGreaterThan(0);
  });

  it("event_media exige rutas del propio evento con el mismo formato en ambas variantes", async () => {
    const client = await signedInClient(env, owner);
    const id = crypto.randomUUID();
    const good = mediaObjectPaths(owner.organizationId, eventId, id, "webp");
    const mixed = await client.from("event_media").insert({ id, event_id: eventId, path_large: good.large, path_small: good.small.replace(".webp", ".jpg"), width: 1, height: 1, bytes: 34 });
    expect(mixed.error?.message).toBe("INVALID_MEDIA_PATH");
  });

  it("list_orphan_media solo para service_role", async () => {
    const client = await signedInClient(env, owner);
    expect((await client.rpc("list_orphan_media", {})).error).not.toBeNull();
    expect((await anonClient(env).rpc("list_orphan_media", {})).error).not.toBeNull();
    const admin = await adminClient(env).rpc("list_orphan_media", { p_min_age: "24 hours" });
    expect(admin.error).toBeNull();
    // Los archivos recién subidos no cuentan como huérfanos (antigüedad mínima).
    expect((admin.data ?? []).some((row) => uploaded.includes(row.name))).toBe(false);
  });
});
