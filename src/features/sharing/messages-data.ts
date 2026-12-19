import "server-only";
import { type EventAccess } from "@/features/events/data/queries";
import { getGuestList, type GroupListItem } from "@/features/guests/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type MessageGroup } from "./domain/messages";
import { DEFAULT_MESSAGES, type MessageKind } from "./domain/whatsapp";

export type MessagesData = {
  groups: (GroupListItem & MessageGroup)[];
  templates: Record<MessageKind, { text: string; isDefault: boolean }>;
  changeNotice: { text: string; at: string } | null;
  /** La invitación publicada no incluye los últimos cambios del borrador. */
  hasUnpublishedChanges: boolean;
};

/** Datos de la pantalla Mensajes (MP+3). El evento ya está verificado; RLS lo repite. */
export async function getMessagesData(access: EventAccess): Promise<MessagesData> {
  const { event } = access;
  const supabase = await createSupabaseServerClient();
  const [list, settings, contacts, publication] = await Promise.all([
    getGuestList(access),
    supabase.from("events").select("reminder_template, change_template, change_notice, change_notice_at").eq("id", event.id).single(),
    supabase.from("guest_groups").select("id, reminded_at, change_notified_at").eq("event_id", event.id).range(0, 999),
    supabase.rpc("get_publication_state", { p_event_id: event.id }),
  ]);
  for (const result of [settings, contacts, publication]) if (result.error) throw result.error;

  const contactById = new Map(contacts.data!.map((row) => [row.id, row]));
  const row = settings.data!;
  const template = (kind: MessageKind, saved: string | null) => ({ text: saved ?? DEFAULT_MESSAGES[kind][event.type], isDefault: saved === null });
  const state = publication.data as { hasUnpublishedChanges?: boolean } | null;
  return {
    groups: list.groups.map((group) => ({
      ...group,
      remindedAt: contactById.get(group.id)?.reminded_at ?? null,
      changeNotifiedAt: contactById.get(group.id)?.change_notified_at ?? null,
    })),
    templates: {
      invitation: template("invitation", event.whatsappTemplate),
      reminder: template("reminder", row.reminder_template),
      change: template("change", row.change_template),
    },
    changeNotice: row.change_notice && row.change_notice_at ? { text: row.change_notice, at: row.change_notice_at } : null,
    hasUnpublishedChanges: state?.hasUnpublishedChanges === true,
  };
}
