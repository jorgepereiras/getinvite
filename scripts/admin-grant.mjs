// Asigna o retira el rol de superadministrador (ADR-032). Solo para el arranque:
// en la iteración C también podrá hacerse desde el panel (por otro superadmin).
//
// Uso:
//   npm run admin:grant -- correo@dominio.com            # otorgar
//   npm run admin:grant -- correo@dominio.com --revoke   # retirar (nunca al último)
//
// Requiere NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY (.env.local). El
// superadmin debe activar la verificación en dos pasos al entrar a /admin.
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();
const revoke = args.includes("--revoke");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Indica un correo válido: npm run admin:grant -- correo@dominio.com [--revoke]");
  process.exit(1);
}
if (!url || !secret) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno.");
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const project = new URL(url).hostname.split(".")[0];

const { data: profile, error } = await admin.from("profiles").select("id, email").eq("email", email).maybeSingle();
if (error) {
  console.error(`Error al buscar el usuario: ${error.message}`);
  process.exit(1);
}
if (!profile) {
  console.error(`No existe un usuario con el correo ${email} en el proyecto ${project}.`);
  process.exit(1);
}

if (revoke) {
  const { count } = await admin.from("platform_operators").select("user_id", { count: "exact", head: true });
  if ((count ?? 0) <= 1) {
    console.error("No se puede retirar al último superadministrador.");
    process.exit(1);
  }
  const { error: deleteError } = await admin.from("platform_operators").delete().eq("user_id", profile.id);
  if (deleteError) {
    console.error(`No se pudo retirar el rol: ${deleteError.message}`);
    process.exit(1);
  }
  console.log(`Proyecto ${project}: ${email} ya no es superadministrador.`);
} else {
  const { error: insertError } = await admin
    .from("platform_operators")
    .upsert({ user_id: profile.id, note: "Asignado con npm run admin:grant" }, { onConflict: "user_id", ignoreDuplicates: true });
  if (insertError) {
    console.error(`No se pudo asignar el rol: ${insertError.message}`);
    process.exit(1);
  }
  console.log(`Proyecto ${project}: ${email} es superadministrador. Al entrar a /admin deberá activar la verificación en dos pasos.`);
}
