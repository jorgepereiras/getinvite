// Purga definitiva de eventos eliminados hace más de 30 días (S-09, RN-16).
//
// Uso:
//   npm run events:purge               # simulación: solo lista
//   npm run events:purge -- --apply    # borra fotos y datos (IRREVERSIBLE; requiere autorización)
//
// También informa de los eventos celebrados hace más de 12 meses (retención), sin
// tocarlos: antes hay que avisar al cliente (docs/security/policies.md §5).
// Lee NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY del entorno (.env.local).
import { createClient } from "@supabase/supabase-js";
import { listDueEvents, listExpiredEvents, purgeEvent, PURGE_AFTER_DAYS, RETENTION_MONTHS } from "./lib/purge-events.mjs";

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== "--apply");
if (unknown.length) {
  console.error(`Opción desconocida: ${unknown.join(", ")}`);
  process.exit(1);
}
const apply = args.includes("--apply");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno.");
  process.exit(1);
}

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
console.log(`Proyecto: ${new URL(url).hostname.split(".")[0]}`);

try {
  const [due, expired] = await Promise.all([listDueEvents(supabase), listExpiredEvents(supabase)]);

  console.log(`\nEliminados hace más de ${PURGE_AFTER_DAYS} días: ${due.length}`);
  for (const event of due) console.log(`  ${event.deleted_at}  ${event.id}  ${event.slug}`);

  console.log(`\nCelebrados hace más de ${RETENTION_MONTHS} meses, sin eliminar (solo aviso): ${expired.length}`);
  for (const event of expired) console.log(`  ${event.starts_at}  ${event.id}  ${event.slug}`);

  if (!apply) {
    console.log(due.length ? "\nSimulación: no se borró nada. Usa --apply para borrar." : "\nNada que purgar.");
  } else {
    let failed = 0;
    for (const event of due) {
      try {
        const { files } = await purgeEvent(supabase, event);
        console.log(`Purgado ${event.id} (${files} archivos)`);
      } catch (error) {
        failed += 1;
        console.error(error instanceof Error ? error.message : String(error));
      }
    }
    console.log(`\nPurgados: ${due.length - failed} · con error: ${failed}`);
    if (failed) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
