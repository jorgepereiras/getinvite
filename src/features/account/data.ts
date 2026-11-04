import "server-only";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProfileDTO = {
  id: string;
  fullName: string;
  email: string;
};

/** Perfil del usuario actual (RLS: solo el propio perfil o el de compañeros). */
export async function getMyProfile(): Promise<ProfileDTO> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("id", user.id)
    .single();
  if (error) throw error;
  return { id: data.id, fullName: data.full_name, email: data.email };
}
