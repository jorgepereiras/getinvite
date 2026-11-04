import "server-only";
import { z } from "zod";
import { type EventStatus } from "@/features/events/domain/status";
import { type OrgRole } from "@/features/organizations/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * DAL del panel de plataforma (ADR-032). Todo pasa por la sesión del
 * superadmin: las RPC `admin_*` y las políticas RLS exigen `aal2` en la base,
 * así que estas consultas no devuelven nada a nadie más.
 */

const overviewSchema = z.object({
  organizations: z.number(),
  users: z.number(),
  usersLast30Days: z.number(),
  events: z.record(z.string(), z.number()),
  guestGroups: z.number(),
  guests: z.number(),
  mediaBytes: z.number(),
  storageBytes: z.number(),
  admins: z.number(),
});
export type AdminOverview = z.infer<typeof overviewSchema>;

export async function getAdminOverview(): Promise<AdminOverview> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_overview");
  if (error) throw error;
  return overviewSchema.parse(data);
}

export type AdminOrganizationRow = {
  id: string;
  name: string;
  createdAt: string;
  ownerEmail: string | null;
  ownerName: string | null;
  members: number;
  eventsTotal: number;
  eventsPublished: number;
};

export async function searchOrganizations(query: string): Promise<AdminOrganizationRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_search_organizations", { p_query: query.slice(0, 100), p_limit: 50 });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    ownerEmail: row.owner_email,
    ownerName: row.owner_name,
    members: Number(row.members),
    eventsTotal: Number(row.events_total),
    eventsPublished: Number(row.events_published),
  }));
}

export type AdminUserRow = {
  id: string;
  email: string;
  fullName: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  isAdmin: boolean;
  banned: boolean;
  organizations: { id: string; name: string; role: OrgRole }[];
};

const userOrgsSchema = z.array(z.object({ id: z.string(), name: z.string(), role: z.enum(["owner", "editor", "viewer"]) }));

export async function searchUsers(query: string): Promise<AdminUserRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_search_users", { p_query: query.slice(0, 100), p_limit: 50 });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    createdAt: row.created_at,
    lastSignInAt: row.last_sign_in_at,
    isAdmin: row.is_admin,
    banned: row.banned,
    organizations: userOrgsSchema.catch([]).parse(row.organizations),
  }));
}

const historySchema = z.array(
  z.object({
    action: z.string(),
    enabledUntil: z.string().nullable(),
    reference: z.string().nullable(),
    notes: z.string().nullable(),
    createdAt: z.string(),
    actorEmail: z.string().nullable(),
  }),
);

export type AdminOrganizationDetail = {
  id: string;
  name: string;
  createdAt: string;
  members: { userId: string; email: string; fullName: string; role: OrgRole }[];
  events: {
    id: string;
    name: string;
    slug: string;
    status: EventStatus;
    startsAtLocal: string;
    timezone: string;
    enabled: boolean;
    subscription: {
      isEnabled: boolean;
      enabledUntil: string | null;
      reference: string | null;
      history: { action: string; enabledUntil: string | null; reference: string | null; notes: string | null; createdAt: string; actorEmail: string | null }[];
    };
    groups: number;
    passes: number;
    attending: number;
  }[];
};

export async function getOrganizationDetail(organizationId: string): Promise<AdminOrganizationDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: org, error } = await supabase.from("organizations").select("id, name, created_at").eq("id", organizationId).maybeSingle();
  if (error) throw error;
  if (!org) return null;

  const [members, events] = await Promise.all([
    supabase.from("organization_members").select("user_id, role, profiles!inner(email, full_name)").eq("organization_id", org.id),
    supabase
      .from("events")
      .select("id, name, slug, status, starts_at_local, timezone, event_enablements(is_enabled)")
      .eq("organization_id", org.id)
      .is("deleted_at", null)
      .order("starts_at", { ascending: true }),
  ]);
  if (members.error) throw members.error;
  if (events.error) throw events.error;
  // event_stats es una vista: PostgREST no la incrusta desde events.
  const stats = events.data.length
    ? await supabase.from("event_stats").select("event_id, groups_total, passes_total, people_attending").in("event_id", events.data.map((row) => row.id))
    : { data: [], error: null };
  if (stats.error) throw stats.error;
  const statsById = new Map((stats.data ?? []).map((row) => [row.event_id, row]));
  const subscriptions = await supabase.rpc("admin_event_subscriptions", { p_organization_id: org.id });
  if (subscriptions.error) throw subscriptions.error;
  const subById = new Map(subscriptions.data.map((row) => [row.event_id, row]));

  const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);
  return {
    id: org.id,
    name: org.name,
    createdAt: org.created_at,
    members: members.data.map((row) => ({ userId: row.user_id, email: row.profiles.email, fullName: row.profiles.full_name, role: row.role })),
    events: events.data.map((row) => {
      const stats = statsById.get(row.id);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
        startsAtLocal: row.starts_at_local,
        timezone: row.timezone,
        enabled: one(row.event_enablements)?.is_enabled ?? false,
        subscription: {
          isEnabled: subById.get(row.id)?.is_enabled ?? false,
          enabledUntil: subById.get(row.id)?.enabled_until ?? null,
          reference: subById.get(row.id)?.reference ?? null,
          history: historySchema.catch([]).parse(subById.get(row.id)?.history ?? []),
        },
        groups: Number(stats?.groups_total ?? 0),
        passes: Number(stats?.passes_total ?? 0),
        attending: Number(stats?.people_attending ?? 0),
      };
    }),
  };
}

export type AuditEntry = {
  id: number;
  createdAt: string;
  actorEmail: string | null;
  action: string;
  organizationId: string | null;
  organizationName: string | null;
  entity: string | null;
  entityId: string | null;
  details: Record<string, unknown>;
};

export async function listAuditLog(filter: { organizationId?: string; limit?: number } = {}): Promise<AuditEntry[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("platform_audit_log")
    .select("id, created_at, actor_id, action, organization_id, entity, entity_id, details")
    .order("id", { ascending: false })
    .limit(filter.limit ?? 100);
  if (filter.organizationId) query = query.eq("organization_id", filter.organizationId);
  const { data, error } = await query;
  if (error) throw error;

  const actorIds = [...new Set(data.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
  const orgIds = [...new Set(data.map((row) => row.organization_id).filter((id): id is string => Boolean(id)))];
  const [actors, orgs] = await Promise.all([
    actorIds.length ? supabase.from("profiles").select("id, email").in("id", actorIds) : Promise.resolve({ data: [], error: null }),
    orgIds.length ? supabase.from("organizations").select("id, name").in("id", orgIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const emailById = new Map((actors.data ?? []).map((row) => [row.id, row.email]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row.name]));

  return data.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    actorEmail: row.actor_id ? (emailById.get(row.actor_id) ?? null) : null,
    action: row.action,
    organizationId: row.organization_id,
    organizationName: row.organization_id ? (orgById.get(row.organization_id) ?? null) : null,
    entity: row.entity,
    entityId: row.entity_id,
    details: (row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {}) as Record<string, unknown>,
  }));
}
