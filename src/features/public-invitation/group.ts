import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "@/lib/validation";
import { clientIp } from "@/lib/http/client-ip";
import { rpcCheckRateLimit, rpcGetGroupInvitation, rpcRegisterInvitationOpen } from "@/lib/supabase/public-rpc";
import { buildInvitationModel, type InvitationModel } from "@/templates/schema/invitation";

/**
 * Enlace personal de un grupo (/i/{token}, F-10). La RPC devuelve SOLO los
 * datos de ese grupo (sin teléfono, etiqueta ni notas internas) y las cuentas
 * bancarias si la sección de regalos es visible (D-06).
 */

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24}$/;

const guestSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  kind: z.enum(["named", "companion"]),
  isChild: z.boolean(),
  isPrimary: z.boolean(),
  rsvpStatus: z.enum(["pending", "attending", "declined"]),
  dietaryNotes: z.string().nullable(),
});

const groupPayloadSchema = z.object({
  invitation: z.unknown(),
  group: z.object({ name: z.string(), passes: z.number().int() }),
  guests: z.array(guestSchema),
  rsvp: z.object({
    enabled: z.boolean(),
    askMessage: z.boolean(),
    askDietary: z.boolean(),
    closed: z.boolean(),
    respondedAt: z.string().nullable(),
    message: z.string().nullable(),
  }),
  /** Solo si hay alguien confirmado (MP+4). */
  pass: z.object({ token: z.string().regex(TOKEN_PATTERN), people: z.number().int() }).nullish(),
  bankAccounts: z.array(
    z.object({
      id: z.string(),
      holderName: z.string(),
      bankName: z.string(),
      clabe: z.string().nullable(),
      accountNumber: z.string().nullable(),
      notes: z.string().nullable(),
    }),
  ),
});

export type GroupGuest = z.infer<typeof guestSchema>;
export type GroupRsvpState = z.infer<typeof groupPayloadSchema>["rsvp"];
export type BankAccount = z.infer<typeof groupPayloadSchema>["bankAccounts"][number];

export type GroupInvitationResult =
  | {
      status: "ok";
      model: InvitationModel;
      group: { name: string; passes: number };
      guests: GroupGuest[];
      rsvp: GroupRsvpState;
      bankAccounts: BankAccount[];
      passToken: string | null;
      requestTime: number;
    }
  | { status: "paused" }
  | { status: "not_found" };

export const getGroupInvitation = cache(async (token: string): Promise<GroupInvitationResult> => {
  await connection();
  if (!TOKEN_PATTERN.test(token)) return { status: "not_found" };
  const data = await rpcGetGroupInvitation(token);
  if (data === null || data === undefined) return { status: "not_found" };
  if (typeof data === "object" && "unavailable" in data) return { status: "paused" };

  const parsed = groupPayloadSchema.safeParse(data);
  if (!parsed.success) {
    console.error(JSON.stringify({ level: "error", event: "group_invitation_invalid", issues: parsed.error.issues.slice(0, 3) }));
    return { status: "not_found" };
  }
  try {
    const model = buildInvitationModel(parsed.data.invitation);
    return {
      status: "ok",
      model,
      group: parsed.data.group,
      guests: parsed.data.guests,
      rsvp: parsed.data.rsvp,
      bankAccounts: parsed.data.bankAccounts,
      passToken: parsed.data.pass?.token ?? null,
      requestTime: Date.now(),
    };
  } catch {
    return { status: "not_found" };
  }
});

/** Frena la enumeración de tokens: visitas a enlaces personales por IP (HMAC). */
export async function allowInvitationView(): Promise<boolean> {
  await connection();
  return rpcCheckRateLimit("invite-view", [await clientIp()], { max: 120, windowSeconds: 600 });
}

/** Apertura del enlace personal (RN-71). */
export async function registerInvitationOpen(token: string): Promise<void> {
  await rpcRegisterInvitationOpen(token);
}
