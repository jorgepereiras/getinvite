// Limpieza de archivos huérfanos del bucket event-media (docs/database/storage.md §5).
//
// Uso:
//   npm run storage:orphans                  # simulación: solo lista
//   npm run storage:orphans -- --apply       # elimina (requiere autorización)
//   npm run storage:orphans -- --min-age-hours=48
//
// Huérfano = archivo con más de N horas (mínimo 24) que no está en event_media
// ni lo usa la versión publicada de su evento (RPC list_orphan_media, solo
// service_role). Los archivos se borran con la API de Storage, nunca con SQL.
// Lee NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY del entorno (.env.local).
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const hoursArg = args.find((arg) => arg.startsWith("--min-age-hours="));
const minAgeHours = Math.max(24, Number(hoursArg?.split("=")[1] ?? 24) || 24);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno.");
  process.exit(1);
}

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const project = new URL(url).hostname.split(".")[0];

const { data, error } = await supabase.rpc("list_orphan_media", { p_min_age: `${minAgeHours} hours` });
if (error) {
  console.error(`No se pudo listar huérfanos: ${error.message}`);
  process.exit(1);
}

console.log(`Proyecto: ${project} · antigüedad mínima: ${minAgeHours} h · huérfanos: ${data.length}`);
for (const row of data) console.log(`  ${row.created_at}  ${row.name}`);

if (!apply) {
  console.log(data.length ? "\nSimulación: no se eliminó nada. Usa --apply para eliminar." : "\nNada que limpiar.");
  process.exit(0);
}

let removed = 0;
for (let i = 0; i < data.length; i += 100) {
  const batch = data.slice(i, i + 100).map((row) => row.name);
  const result = await supabase.storage.from("event-media").remove(batch);
  if (result.error) {
    console.error(`Error al eliminar el lote ${i / 100 + 1}: ${result.error.message}`);
    process.exit(1);
  }
  removed += result.data.length;
}
console.log(`\nEliminados: ${removed}`);
