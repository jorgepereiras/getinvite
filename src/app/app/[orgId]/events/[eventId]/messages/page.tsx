import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { LinkButton } from "@/components/ui/link-button";
import { Skeleton } from "@/components/ui/skeleton";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import { markGroupSent } from "@/features/guests/actions";
import { GROUP_STATE } from "@/features/guests/domain/labels";
import { markGroupMessage, saveChangeNotice, updateWhatsappTemplate } from "@/features/sharing/actions";
import { ChangeNoticeForm } from "@/features/sharing/components/change-notice-form";
import { MessageList, type MessageRow } from "@/features/sharing/components/message-list";
import { TemplateEditor } from "@/features/sharing/components/template-editor";
import { lastSentAt, REMINDER_PAUSE_DAYS, splitGroups } from "@/features/sharing/domain/messages";
import { type MessageKind } from "@/features/sharing/domain/whatsapp";
import { getMessagesData } from "@/features/sharing/messages-data";
import { groupWhatsAppUrl, sampleValues } from "@/features/sharing/share";
import { logPlatformAccess } from "@/lib/auth/platform";
import { cn } from "@/lib/utils/cn";

export const metadata: Metadata = { title: "Mensajes" };

const TABS: { kind: MessageKind; param: string; label: string; help: string; doneTitle: string; empty: string }[] = [
  {
    kind: "invitation",
    param: "invitacion",
    label: "Invitación",
    help: "Para los grupos a los que aún no les mandas su enlace.",
    doneTitle: "Ya enviadas",
    empty: "Ya enviaste la invitación a todos tus grupos.",
  },
  {
    kind: "reminder",
    param: "recordatorio",
    label: "Recordatorio",
    help: "Para quienes ya recibieron la invitación y no han contestado por todos.",
    doneTitle: `Recordados en los últimos ${REMINDER_PAUSE_DAYS} días`,
    empty: "No hay nadie por recordar en este momento.",
  },
  {
    kind: "change",
    param: "cambio",
    label: "Aviso de cambio",
    help: "Si cambió la fecha, la hora o el lugar. No incluye a quienes dijeron que no asistirán.",
    doneTitle: "Ya avisados",
    empty: "Ya avisaste a todos.",
  },
];

/** P-22 Mensajes (MP+3): invitación, recordatorio y aviso de cambio por wa.me. Owner y editor. */
export default function MessagesPage({ params, searchParams }: PageProps<"/app/[orgId]/events/[eventId]/messages">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
      <Messages params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Messages({ params, searchParams }: Pick<PageProps<"/app/[orgId]/events/[eventId]/messages">, "params" | "searchParams">) {
  const { orgId, eventId } = await params;
  const { tipo } = await searchParams;
  const access = await requireEventAccess(orgId, eventId, ["owner", "editor"]);
  const { event } = access;
  const org = access.organization.id;
  const base = `/app/${org}/events/${event.id}`;
  if (!canEditEvent(access)) return <InlineAlert tone="info" title="Evento archivado: ya no se pueden enviar mensajes." />;
  if (access.organization.supportMode) {
    await logPlatformAccess("support.view_guests", { organizationId: org, entity: "events", entityId: event.id });
  }

  const data = await getMessagesData(access);
  const context = { now: new Date(), changeNoticeAt: data.changeNotice?.at ?? null };
  const split = {
    invitation: splitGroups("invitation", data.groups, context),
    reminder: splitGroups("reminder", data.groups, context),
    change: splitGroups("change", data.groups, context),
  };
  // Sin ?tipo=, la primera tarea pendiente: invitar y después recordar.
  const suggested: MessageKind = split.invitation.todo.length > 0 || split.reminder.todo.length === 0 ? "invitation" : "reminder";
  const tab = TABS.find((item) => item.param === tipo) ?? TABS.find((item) => item.kind === suggested)!;
  const { kind } = tab;
  const template = data.templates[kind];
  const change = data.changeNotice?.text;

  const dates = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: event.timezone });
  const toRow = (group: (typeof data.groups)[number]): MessageRow => {
    const last = lastSentAt(kind, group);
    const notes = [
      kind === "invitation" ? null : GROUP_STATE[group.rsvpState].label,
      kind === "reminder" && group.sentAt ? `Invitación: ${dates.format(new Date(group.sentAt))}` : null,
      last ? `${kind === "reminder" ? "Último recordatorio" : "Enviado"}: ${dates.format(new Date(last))}` : null,
      group.phone ? null : "Sin teléfono: elegirás el contacto en WhatsApp",
    ];
    return {
      id: group.id,
      name: group.name,
      href: `${base}/guests/${group.id}`,
      note: notes.filter(Boolean).join(" · "),
      url: groupWhatsAppUrl(
        event,
        { name: group.name, passes: group.passes, phone: group.phone, link: group.link },
        { template: template.text, change },
      ),
    };
  };

  return (
    <section className="flex flex-col gap-6" aria-labelledby="messages-title">
      <div>
        <h2 id="messages-title" className="font-display text-display-md font-medium text-ink">
          Mensajes
        </h2>
        <p className="text-body-sm text-ink-muted">Cada botón abre WhatsApp con el mensaje listo. Tú lo revisas y lo envías; no hay envíos automáticos.</p>
      </div>

      {data.groups.length === 0 ? (
        <EmptyState
          title="Primero agrega a tus invitados"
          description="Cuando tengas grupos, desde aquí les mandarás su invitación, recordatorios y avisos."
          action={
            <LinkButton href={`${base}/guests`} variant="primary">
              Ir a Invitados
            </LinkButton>
          }
        />
      ) : (
        <>
          <nav aria-label="Tipo de mensaje" className="flex flex-wrap gap-2">
            {TABS.map((item) => {
              const active = item.kind === kind;
              const count = split[item.kind].todo.length;
              return (
                <Link
                  key={item.kind}
                  href={`${base}/messages?tipo=${item.param}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold whitespace-nowrap",
                    active ? "border-primary bg-primary text-white" : "border-line-strong bg-surface text-ink hover:bg-paper",
                  )}
                >
                  {item.label}
                  {count > 0 ? (
                    <span className={active ? "text-white/80" : "text-ink-muted"}>
                      {count}
                      <span className="sr-only"> por enviar</span>
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          <p className="-mt-2 text-body text-ink-muted">{tab.help}</p>

          {event.status !== "published" ? (
            <InlineAlert tone="warning" title={event.status === "paused" ? "Tu invitación está pausada" : "Tu invitación aún no está publicada"}>
              Tus invitados no podrán abrir el enlace hasta que esté publicada.{" "}
              <Link href={`${base}/editor`} className="font-semibold underline">
                Ir a la invitación
              </Link>
            </InlineAlert>
          ) : null}
          {kind === "reminder" && event.rsvpDeadline && Date.parse(event.rsvpDeadline) < context.now.getTime() ? (
            <InlineAlert tone="warning" title="La fecha límite para confirmar ya pasó">
              Tus invitados ya no pueden contestar.{" "}
              <Link href={`${base}/editor?ajuste=confirmaciones`} className="font-semibold underline">
                Cambiar la fecha límite
              </Link>
            </InlineAlert>
          ) : null}
          {kind === "change" && event.status === "published" && data.hasUnpublishedChanges ? (
            <InlineAlert tone="warning" title="Tienes cambios sin publicar">
              Publícalos antes de avisar, para que tus invitados vean la información correcta.{" "}
              <Link href={`${base}/editor`} className="font-semibold underline">
                Ir a publicar
              </Link>
            </InlineAlert>
          ) : null}

          {kind === "change" ? (
            <Card>
              <ChangeNoticeForm
                key={data.changeNotice?.at ?? "nuevo"}
                eventId={event.id}
                current={change ?? null}
                notified={split.change.done.length}
                action={saveChangeNotice.bind(null, org)}
              />
            </Card>
          ) : null}

          {kind !== "change" || change ? (
            <MessageList
              key={kind}
              kind={kind}
              eventId={event.id}
              todo={split[kind].todo.map(toRow)}
              done={split[kind].done.map(toRow)}
              doneTitle={tab.doneTitle}
              emptyText={split[kind].done.length === 0 && kind !== "reminder" ? "No hay grupos a los que enviar este mensaje." : tab.empty}
              mark={kind === "invitation" ? markGroupSent.bind(null, org) : markGroupMessage.bind(null, org)}
            />
          ) : null}

          <details key={`texto-${kind}`} className="rounded-lg border border-line bg-surface p-4 sm:p-5">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">Cambiar el texto del mensaje</summary>
            <div className="pt-4">
              <TemplateEditor
                key={kind}
                eventId={event.id}
                kind={kind}
                initial={template.text}
                isDefault={template.isDefault}
                sample={{ ...sampleValues(event), ...(kind === "change" ? { cambio: change ?? "La recepción ahora será a las 8:00 p. m." } : {}) }}
                action={updateWhatsappTemplate.bind(null, org)}
              />
            </div>
          </details>
        </>
      )}
    </section>
  );
}
