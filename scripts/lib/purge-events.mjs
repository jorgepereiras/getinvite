// Lógica de la purga de eventos eliminados (S-09, RN-16). La usan
// scripts/events-purge.mjs y la prueba de integración.

export const PURGE_AFTER_DAYS = 30;
export const RETENTION_MONTHS = 12;

const BUCKET = "event-media";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Eventos eliminados antes de esta fecha se purgan. */
export function purgeCutoff(now = new Date()) {
  return new Date(now.getTime() - PURGE_AFTER_DAYS * DAY_MS).toISOString();
}

/** Eventos celebrados antes de esta fecha superaron la retención. */
export function retentionCutoff(now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
  return cutoff.toISOString();
}

/**
 * Eventos con eliminación lógica de hace más de 30 días.
 * @returns {Promise<{ id: string, organization_id: string, slug: string, deleted_at: string }[]>}
 */
export async function listDueEvents(supabase, now = new Date()) {
  const { data, error } = await supabase
    .from("events")
    .select("id, organization_id, slug, deleted_at")
    .lt("deleted_at", purgeCutoff(now))
    .order("deleted_at");
  if (error) throw new Error(`No se pudieron listar los eventos eliminados: ${error.message}`);
  return data;
}

/** Eventos NO eliminados cuya fecha pasó hace más de 12 meses (solo informativo). */
export async function listExpiredEvents(supabase, now = new Date()) {
  const { data, error } = await supabase
    .from("events")
    .select("id, slug, starts_at")
    .is("deleted_at", null)
    .lt("starts_at", retentionCutoff(now))
    .order("starts_at");
  if (error) throw new Error(`No se pudo revisar la retención: ${error.message}`);
  return data;
}

/**
 * Borra las fotos con la API de Storage y después la fila (las tablas hijas caen
 * en cascada). Si las fotos fallan, la fila se conserva para reintentar. La
 * condición sobre `deleted_at` se repite en el DELETE: un evento vigente nunca
 * puede borrarse por aquí.
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {{ id: string, organization_id: string }} event
 */
export async function purgeEvent(supabase, event, now = new Date()) {
  const storage = supabase.storage.from(BUCKET);
  const prefix = `org/${event.organization_id}/event/${event.id}`;

  const check = await supabase
    .from("events")
    .select("id")
    .eq("id", event.id)
    .eq("organization_id", event.organization_id)
    .lt("deleted_at", purgeCutoff(now))
    .maybeSingle();
  if (check.error) throw new Error(`No se pudo verificar ${event.id}: ${check.error.message}`);
  if (!check.data) throw new Error(`El evento ${event.id} no cumple las condiciones de purga.`);

  let files = 0;
  for (;;) {
    const { data, error } = await storage.list(prefix, { limit: 100 });
    if (error) throw new Error(`No se pudieron listar las fotos de ${event.id}: ${error.message}`);
    if (!data.length) break;
    const removed = await storage.remove(data.map((file) => `${prefix}/${file.name}`));
    if (removed.error) throw new Error(`No se pudieron borrar las fotos de ${event.id}: ${removed.error.message}`);
    if (!removed.data.length) throw new Error(`Storage no borró las fotos de ${event.id}.`);
    files += removed.data.length;
  }

  const { data, error } = await supabase
    .from("events")
    .delete()
    .eq("id", event.id)
    .lt("deleted_at", purgeCutoff(now))
    .select("id");
  if (error) throw new Error(`No se pudo borrar ${event.id}: ${error.message}`);
  if (data.length !== 1) throw new Error(`El evento ${event.id} no se borró.`);
  return { files };
}
