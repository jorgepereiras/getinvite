"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { type ActionResult } from "@/lib/errors/action-result";
import { type MediaSlot } from "@/templates/schema/media";
import type { EditorMedia } from "../data";
import { SmallButton } from "./fields";
import { AltInput, type MediaActions, UploadDropzone, UploadQueue } from "./media-panel";
import { useMediaUploads } from "./use-media-uploads";

const SLOT_LABEL: Record<MediaSlot, string> = { background: "Foto de fondo", photos: "Fotos de la sección" };

/**
 * Fotos propias de una sección (MP+1): subir, reutilizar las del evento, ordenar
 * y quitar. Quitar no elimina la foto: eso se hace en Portada o Galería.
 * Con un máximo de 1, elegir o subir otra reemplaza la actual.
 */
export function SectionMediaPanel({
  organizationId,
  eventId,
  sectionId,
  slot,
  max,
  mediaIds,
  media,
  mediaBaseUrl,
  quotaBytes,
  emptyHint,
  actions,
}: {
  organizationId: string;
  eventId: string;
  sectionId: string;
  slot: MediaSlot;
  max: number;
  mediaIds: string[];
  media: EditorMedia[];
  mediaBaseUrl: string;
  quotaBytes: number;
  /** Qué se muestra en la invitación mientras no haya foto. */
  emptyHint: string;
  actions: MediaActions;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const used = media.reduce((sum, item) => sum + item.bytes, 0);
  const selected = mediaIds.map((id) => media.find((item) => item.id === id)).filter((item) => item !== undefined);
  const others = media.filter((item) => !mediaIds.includes(item.id));
  const full = mediaIds.length >= max;

  const show = (result: ActionResult<unknown>) =>
    setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
  const save = (ids: string[]) => actions.setSection({ eventId, sectionId, slot, mediaIds: ids });

  const run = (task: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await task();
      show(result);
      if (result.ok) router.refresh();
    });

  const uploads = useMediaUploads({
    organizationId,
    eventId,
    register: actions.register,
    onUploaded: async (uploaded) => {
      const next = max === 1 ? uploaded.slice(-1) : [...mediaIds, ...uploaded].slice(0, max);
      const result = await save(next);
      const left = max === 1 ? 0 : mediaIds.length + uploaded.length - next.length;
      if (result.ok && left > 0) {
        setMessage({ tone: "success", text: `Esta sección admite ${max} fotos: ${left} quedaron disponibles en tu evento.` });
      } else {
        show(result);
      }
      router.refresh();
    },
  });

  const move = (from: number, to: number) => {
    const next = [...mediaIds];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    run(() => save(next));
  };

  return (
    <div className="flex flex-col gap-4 rounded-md border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-sm font-semibold text-ink">
          {SLOT_LABEL[slot]} ({mediaIds.length} de {max})
        </span>
        <span className="text-caption text-ink-muted">
          {(used / 1_048_576).toFixed(1)} de {Math.round(quotaBytes / 1_048_576)} MB
        </span>
      </div>
      <p className="text-caption text-ink-muted">
        {selected.length === 0 ? `${emptyHint} ` : ""}Las fotos se guardan al momento en el borrador.
      </p>

      {mediaIds.length > max ? (
        <InlineAlert tone="warning" title={`Este diseño muestra solo ${max === 1 ? "la primera foto" : `las primeras ${max} fotos`}.`} />
      ) : null}

      {selected.length > 0 ? (
        <ul aria-label="Fotos en esta sección" className="flex flex-col gap-2">
          {selected.map((item, index) => (
            <li key={item.id} className="flex gap-3 rounded-md border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
              <img src={`${mediaBaseUrl}${item.pathSmall}`} alt="" loading="lazy" className="size-16 shrink-0 rounded-sm object-cover" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {slot === "photos" ? (
                  <AltInput value={item.alt ?? ""} disabled={pending} onSave={(alt) => run(() => actions.updateAlt({ eventId, mediaId: item.id, alt }))} />
                ) : null}
                <div className="flex flex-wrap gap-1.5">
                  {selected.length > 1 ? (
                    <>
                      <SmallButton disabled={pending || index === 0} onClick={() => move(index, index - 1)} label="Subir en la sección">↑</SmallButton>
                      <SmallButton disabled={pending || index === selected.length - 1} onClick={() => move(index, index + 1)} label="Bajar en la sección">↓</SmallButton>
                    </>
                  ) : null}
                  <SmallButton disabled={pending} onClick={() => run(() => save(mediaIds.filter((id) => id !== item.id)))} label="Quitar de la sección">Quitar</SmallButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {full && max > 1 ? (
        <p className="text-caption text-ink-muted">Llegaste al máximo de esta sección. Quita una foto para agregar otra.</p>
      ) : (
        <UploadDropzone
          multiple={max > 1}
          busy={uploads.busy}
          disabled={pending}
          onFiles={(files) => {
            setMessage(null);
            void uploads.upload(files);
          }}
        />
      )}
      <UploadQueue items={uploads.items} onDismiss={uploads.dismiss} />
      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}

      {others.length > 0 && !(full && max > 1) ? (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-semibold text-ink-muted">O usa una foto de tu evento</span>
          <ul className="grid grid-cols-4 gap-2">
            {others.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={pending || uploads.busy}
                  onClick={() => run(() => save(max === 1 ? [item.id] : [...mediaIds, item.id]))}
                  aria-label={item.alt ? `Usar en esta sección: ${item.alt}` : "Usar en esta sección"}
                  className="block w-full overflow-hidden rounded-md border-2 border-transparent hover:border-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
                  <img src={`${mediaBaseUrl}${item.pathSmall}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
