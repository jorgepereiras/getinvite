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

/** Exige sesión; si no hay, redirige a /login (conservando la ruta de retorno). */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(loginPath(nextPath));
  return user;
}
