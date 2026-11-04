import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { canEditEvent, requireEventAccess } from "@/features/events/data/queries";
import {
  deleteGroup,
  deleteGuest,
  markGroupSent,
  moveGuest,
  recordGroupRsvp,
  regenerateGroupLink,
  saveGuest,
  setPrimaryGuest,
  updateGroup,
} from "@/features/guests/actions";
import { GroupForm } from "@/features/guests/components/group-form";
import { GroupGuests } from "@/features/guests/components/group-guests";
import { OrganizerRsvp } from "@/features/guests/components/organizer-rsvp";
import { DeleteGroupAction, GroupLinkPanel } from "@/features/guests/components/group-link-actions";
import { getGroupDetail, getGuestList } from "@/features/guests/data";
import { freePasses, GROUP_STATE } from "@/features/guests/domain/labels";
import { cleanName, findHomonyms, nameKey } from "@/features/guests/domain/names";
import { formatPhone } from "@/features/guests/domain/phone";
import { QrPreview, SentToggle, WhatsAppButton } from "@/features/sharing/components/share-controls";
import { logPlatformAccess } from "@/lib/auth/platform";

export const metadata: Metadata = { title: "Grupo de invitados" };

const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/** P-12 Detalle de grupo. Un grupo de otro evento u organización → 404. */
export default function GroupPage({ params }: PageProps<"/app/[orgId]/events/[eventId]/guests/[groupId]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] w-full" />}>
      <Group params={params} />
    </Suspense>
  );
}

async function Group({ params }: Pick<PageProps<"/app/[orgId]/events/[eventId]/guests/[groupId]">, "params">) {
  const { orgId, eventId, groupId } = await params;
  if (!z.uuid().safeParse(groupId).success) notFound();
  const access = await requireEventAccess(orgId, eventId);
  const detail = await getGroupDetail(access, groupId);
  if (!detail) notFound();
  if (access.organization.supportMode) {
    await logPlatformAccess("support.view_group", { organizationId: access.organization.id, entity: "guest_groups", entityId: groupId });
  }
  const { group, otherGroups, eventGuests } = detail;
  const canEdit = canEditEvent(access);
  const org = access.organization.id;
  const base = `/app/${org}/events/${access.event.id}/guests`;
  const state = GROUP_STATE[group.rsvpState];

  const homonymsByName = findHomonyms(
    group.guests.filter((guest) => guest.kind === "named").map((guest) => ({ name: guest.fullName, groupId: group.id })),
    eventGuests,
  );
  const homonyms = Object.fromEntries(
    group.guests.map((guest) => [guest.id, (homonymsByName.get(cleanName(guest.fullName)) ?? []).map((ref) => ref.groupName)]),
  );
  const sameName = otherGroups.filter((other) => nameKey(other.name) === nameKey(group.name));
  const labels = canEdit ? (await getGuestList(access)).labels : [];

  return (
    <div className="flex flex-col gap-6">
      <Link href={base} className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeftIcon />
        Invitados
      </Link>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-display-md font-medium text-ink">{group.name}</h2>
          {group.label ? <Badge>{group.label}</Badge> : null}
          <Badge tone={state.tone}>{state.label}</Badge>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-ink-muted">
          <Stat label="Pases">{group.passes}</Stat>
          <Stat label="Confirmados">{group.attendingTotal}</Stat>
          <Stat label="No asisten">{group.declined}</Stat>
          <Stat label="Pendientes">{group.pending}</Stat>
          <Stat label="Acompañantes permitidos">{freePasses(group)}</Stat>
        </dl>
      </header>

      {sameName.length ? (
        <InlineAlert tone="warning" title="Hay otro grupo con el mismo nombre">
          {sameName.map((other) => (
            <Link key={other.id} href={`${base}/${other.id}`} className="font-semibold underline">
              {other.name}
            </Link>
          ))}
          . Si es el mismo, elimina uno; si no, distínguelos (p. ej. agrega un apellido).
        </InlineAlert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <h3 className="text-title font-semibold text-ink">Invitados</h3>
            <GroupGuests
              eventId={access.event.id}
              groupId={group.id}
              passes={group.passes}
              guests={group.guests}
              homonyms={homonyms}
              otherGroups={otherGroups}
              canEdit={canEdit}
              actions={{
                save: saveGuest.bind(null, org),
                remove: deleteGuest.bind(null, org),
                setPrimary: setPrimaryGuest.bind(null, org),
                move: moveGuest.bind(null, org),
              }}
            />
          </Card>

          <Card className="flex flex-col gap-4">
            <h3 className="text-title font-semibold text-ink">Confirmación</h3>
            <OrganizerRsvp
              eventId={access.event.id}
              groupId={group.id}
              passes={group.passes}
              guests={group.guests}
              history={group.history}
              canEdit={canEdit}
              action={recordGroupRsvp.bind(null, org)}
            />
          </Card>

          <Card className="flex flex-col gap-4">
            <h3 className="text-title font-semibold text-ink">Datos del grupo</h3>
            {canEdit ? (
              <GroupForm
                eventId={access.event.id}
                action={updateGroup.bind(null, org)}
                labels={labels}
                group={{
                  groupId: group.id,
                  name: group.name,
                  passes: group.passes,
                  phone: group.phone,
                  label: group.label,
                  notes: group.notes,
                  namedCount: group.namedCount,
                }}
              />
            ) : (
              <dl className="grid gap-3 sm:grid-cols-2">
                <Stat label="Teléfono">{group.phone ? formatPhone(group.phone) : "—"}</Stat>
                <Stat label="Etiqueta">{group.label ?? "—"}</Stat>
                <Stat label="Notas internas">{group.notes ?? "—"}</Stat>
              </dl>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <h3 className="text-title font-semibold text-ink">Enlace personal</h3>
            <GroupLinkPanel
              eventId={access.event.id}
              groupId={group.id}
              groupName={group.name}
              link={group.link}
              canEdit={canEdit}
              regenerate={regenerateGroupLink.bind(null, org)}
            />
            <QrPreview src={`${base}/${group.id}/qr`} label={`Código QR de la invitación de ${group.name}`} />
            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2">
                <WhatsAppButton
                  href={group.whatsappUrl}
                  label={group.phone ? `WhatsApp a ${formatPhone(group.phone)}` : "Compartir por WhatsApp"}
                  ariaLabel={`Enviar por WhatsApp a ${group.name}`}
                  markSent={markGroupSent.bind(null, org, { eventId: access.event.id, groupId: group.id, sent: true })}
                />
                <SentToggle sent={Boolean(group.sentAt)} eventId={access.event.id} groupId={group.id} action={markGroupSent.bind(null, org)} />
              </div>
            ) : null}
            <dl className="flex flex-col gap-1 text-body-sm text-ink-muted">
              <Stat label="Enviado">{group.sentAt ? dateFormat.format(new Date(group.sentAt)) : "No"}</Stat>
              <Stat label="Aperturas">{group.openCount}</Stat>
              {group.tokenRotatedAt ? <Stat label="Regenerado">{dateFormat.format(new Date(group.tokenRotatedAt))}</Stat> : null}
              {group.source === "csv_import" ? <Stat label="Origen">Importado de CSV</Stat> : null}
            </dl>
          </Card>
          {canEdit ? (
            <DeleteGroupAction eventId={access.event.id} groupId={group.id} groupName={group.name} attending={group.attendingTotal} action={deleteGroup.bind(null, org)} />
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-1">
      <dt>{label}:</dt>
      <dd className="font-semibold text-ink">{children}</dd>
    </div>
  );
}
