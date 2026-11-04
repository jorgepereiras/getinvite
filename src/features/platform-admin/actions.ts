"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { hasPlatformAccess, logPlatformAccess } from "@/lib/auth/platform";

/**
 * Abrir una organización en modo soporte (ADR-032): registra la entrada en la
 * bitácora y lleva al panel normal de esa organización.
 */
export async function openSupportMode(formData: FormData): Promise<void> {
  const organizationId = z.uuid().safeParse(formData.get("organizationId"));
  if (!organizationId.success || !(await hasPlatformAccess())) redirect("/admin");
  await logPlatformAccess("support.open", { organizationId: organizationId.data });
  redirect(`/app/${organizationId.data}`);
}
