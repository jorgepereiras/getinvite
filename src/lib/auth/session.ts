import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginPath } from "./redirects";

export type SessionUser = {
  id: string;
  email: string;
};

/**
 * Usuario de la petición actual a partir del JWT verificado con `getClaims()`
 * (nunca `getSession()` en servidor). Memorizado por petición con `cache`.
 * Llamar dentro de un <Suspense> (lee cookies; ADR-003).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
  };
});

/**
 * `true` si el usuario entró con una contraseña temporal entregada por el
 * superadmin y aún no la cambia (ADR-032).
 */
export const mustChangePassword = cache(async (userId: string): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("must_change_password").eq("id", userId).maybeSingle();
  return data?.must_change_password ?? false;
});

/** Página para crear la contraseña propia tras recibir una temporal. */
export const FIRST_PASSWORD_PATH = "/reset-password?inicial=1";

/**
 * Exige sesión; si no hay, redirige a /login (conservando la ruta de retorno).
 * Con contraseña temporal pendiente de cambio, envía a crear la contraseña propia.
 */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(loginPath(nextPath));
  if (await mustChangePassword(user.id)) redirect(FIRST_PASSWORD_PATH);
  return user;
}
