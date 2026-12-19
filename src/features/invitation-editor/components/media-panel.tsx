"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Spinner } from "@/components/ui/spinner";
import { type ActionResult } from "@/lib/errors/action-result";
import { ACCEPTED_ORIGINAL_EXTENSIONS, ACCEPTED_ORIGINAL_TYPES } from "@/lib/media/image-file";
import type { EditorMedia } from "../data";
import { SmallButton } from "./fields";
import { UPLOAD_STATUS_LABEL, type UploadItem, useMediaUploads } from "./use-media-uploads";

const GALLERY_MAX = 20;

export type MediaActions = {
  register: (input: unknown) => Promise<ActionResult<{ mediaId: string }>>;
  setCover: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  setGallery: (input: unknown) => Promise<ActionResult>;
  setSection: (input: unknown) => Promise<ActionResult>;
  updateAlt: (input: unknown) => Promise<ActionResult>;
  remove: (input: unknown) => Promise<ActionResult<{ version: number | null }>>;
};

/**
 * Fotos del evento (F-08): subir, portada, galería (orden), texto alternativo y eliminar.
 * Mode "cover" (Portada) o "gallery" (Galería). Storage: docs/database/storage.md.
 */
export function MediaPanel({
  mode,
  organizationId,
  eventId,
  media,
  coverMediaId,
  mediaBaseUrl,
  quotaBytes,
  actions,
  onVersion,
}: {
  mode: "cover" | "gallery";
  organizationId: string;
  eventId: string;
  media: EditorMedia[];
  coverMediaId: string | null;
  mediaBaseUrl: string;
  quotaBytes: number;
  actions: MediaActions;
  onVersion: (version: number) => void;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const used = media.reduce((sum, item) => sum + item.bytes, 0);
  const gallery = media
    .filter((item) => item.galleryPosition !== null)
    .sort((a, b) => (a.galleryPosition ?? 0) - (b.galleryPosition ?? 0));

  const uploads = useMediaUploads({
    organizationId,
    eventId,
    register: actions.register,
    onUploaded: async (mediaIds) => {
      if (mode === "cover") {
        const cover = await actions.setCover({ eventId, mediaId: mediaIds.at(-1) });
        if (cover.ok) onVersion(cover.data.version);
      } else {
        const room = Math.max(0, GALLERY_MAX - gallery.length);
        if (room > 0) {
          await actions.setGallery({ eventId, mediaIds: [...gallery.map((item) => item.id), ...mediaIds.slice(0, room)] });
        }
      }
      setMessage({ tone: "success", text: mediaIds.length === 1 ? "Foto agregada." : `${mediaIds.length} fotos agregadas.` });
      router.refresh();
    },
  });

  const run = (task: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await task();
      setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
      if (result.ok) router.refresh();
    });

  const remove = (mediaId: string) => {
    if (!window.confirm("¿Eliminar esta foto? Se quitará de la portada, la galería y las secciones que la usen.")) return;
    run(async () => {
      const result = await actions.remove({ eventId, mediaId });
      if (result.ok && result.data.version) onVersion(result.data.version);
      return result;
    });
  };

  return (
    <div className="flex flex-col gap-4 rounded-md border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-sm font-semibold text-ink">{mode === "cover" ? "Foto de portada" : "Fotos de la galería"}</span>
        <span className="text-caption text-ink-muted">
          {(used / 1_048_576).toFixed(1)} de {Math.round(quotaBytes / 1_048_576)} MB
        </span>
      </div>

      <UploadDropzone
        multiple={mode === "gallery"}
        busy={uploads.busy}
        onFiles={(files) => {
          setMessage(null);
          void uploads.upload(files);
        }}
      />

      <UploadQueue items={uploads.items} onDismiss={uploads.dismiss} />
      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}

      {mode === "cover" ? (
        <CoverGrid
          media={media}
          coverMediaId={coverMediaId}
          mediaBaseUrl={mediaBaseUrl}
          pending={pending}
          onSelect={(mediaId) =>
            run(async () => {
              const result = await actions.setCover({ eventId, mediaId });
              if (result.ok) onVersion(result.data.version);
              return result;
            })
          }
          onDelete={remove}
        />
      ) : (
        <GalleryList
          media={media}
          gallery={gallery}
          mediaBaseUrl={mediaBaseUrl}
          pending={pending}
          onOrder={(ids) => run(() => actions.setGallery({ eventId, mediaIds: ids }))}
          onAlt={(mediaId, alt) => run(() => actions.updateAlt({ eventId, mediaId, alt }))}
          onDelete={remove}
        />
      )}
    </div>
  );
}

export function UploadDropzone({
  multiple,
  busy,
  disabled = false,
  onFiles,
}: {
  multiple: boolean;
  busy: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <label className="flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed border-line-strong bg-surface p-4 text-center text-body-sm has-[:disabled]:cursor-progress has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne">
      <input
        type="file"
        accept={[...ACCEPTED_ORIGINAL_TYPES, ...ACCEPTED_ORIGINAL_EXTENSIONS].join(",")}
        multiple={multiple}
        className="sr-only"
        disabled={busy || disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {busy ? (
        <span className="flex items-center gap-2 text-ink-muted">
          <Spinner /> Procesando fotos…
        </span>
      ) : (
        <>
          <span className="font-semibold text-primary">Subir {multiple ? "fotos" : "foto"}</span>
          <span className="text-caption text-ink-muted">JPG, PNG o WebP de hasta 20 MB. Se optimizan automáticamente.</span>
        </>
      )}
    </label>
  );
}

/** Cola visible: vista previa local + estado por archivo (región viva para lectores de pantalla). */
export function UploadQueue({ items, onDismiss }: { items: UploadItem[]; onDismiss: (key: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul aria-live="polite" aria-label="Fotos en proceso" className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-3 rounded-md border border-line bg-surface p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) */}
          <img src={item.previewUrl} alt="" className="size-12 shrink-0 rounded-sm object-cover" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body-sm text-ink">{item.name}</span>
            <span className={`flex items-center gap-1.5 text-caption ${item.status === "error" ? "text-danger" : "text-ink-muted"}`}>
              {item.status === "error" || item.status === "done" ? null : <Spinner />}
              {item.status === "error" ? item.message : UPLOAD_STATUS_LABEL[item.status]}
            </span>
          </div>
          {item.status === "error" ? (
            <SmallButton onClick={() => onDismiss(item.key)} label={`Descartar ${item.name}`}>
              ✕
            </SmallButton>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function CoverGrid({
  media,
  coverMediaId,
  mediaBaseUrl,
  pending,
  onSelect,
  onDelete,
}: {
  media: EditorMedia[];
  coverMediaId: string | null;
  mediaBaseUrl: string;
  pending: boolean;
  onSelect: (mediaId: string | null) => void;
  onDelete: (mediaId: string) => void;
}) {
  if (media.length === 0) return <p className="text-caption text-ink-muted">Aún no hay fotos.</p>;
  return (
    <ul className="grid grid-cols-3 gap-2">
      {media.map((item) => {
        const isCover = item.id === coverMediaId;
        return (
          <li key={item.id} className="flex flex-col gap-1">
            <button
              type="button"
              disabled={pending}
              onClick={() => onSelect(isCover ? null : item.id)}
              aria-pressed={isCover}
              aria-label={isCover ? "Quitar como portada" : "Usar como portada"}
              className={`overflow-hidden rounded-md border-2 ${isCover ? "border-primary" : "border-transparent"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
              <img src={`${mediaBaseUrl}${item.pathSmall}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
            </button>
            <span className="text-caption text-ink-muted">{isCover ? "★ Portada" : "Usar como portada"}</span>
            <SmallButton disabled={pending} onClick={() => onDelete(item.id)} label="Eliminar foto">
              Eliminar
            </SmallButton>
          </li>
        );
      })}
    </ul>
  );
}

function GalleryList({
  media,
  gallery,
  mediaBaseUrl,
  pending,
  onOrder,
  onAlt,
  onDelete,
}: {
  media: EditorMedia[];
  gallery: EditorMedia[];
  mediaBaseUrl: string;
  pending: boolean;
  onOrder: (ids: string[]) => void;
  onAlt: (mediaId: string, alt: string) => void;
  onDelete: (mediaId: string) => void;
}) {
  const ids = gallery.map((item) => item.id);
  const others = media.filter((item) => item.galleryPosition === null);
  const move = (from: number, to: number) => {
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    onOrder(next);
  };
  if (media.length === 0) return <p className="text-caption text-ink-muted">Aún no hay fotos.</p>;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-muted">
        En la galería: {gallery.length} de {GALLERY_MAX}
      </p>
      <ul className="flex flex-col gap-2">
        {[...gallery, ...others].map((item) => {
          const index = ids.indexOf(item.id);
          const inGallery = index >= 0;
          return (
            <li key={item.id} className="flex gap-3 rounded-md border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
              <img src={`${mediaBaseUrl}${item.pathSmall}`} alt="" loading="lazy" className="size-16 shrink-0 rounded-sm object-cover" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <AltInput value={item.alt ?? ""} disabled={pending} onSave={(alt) => onAlt(item.id, alt)} />
                <div className="flex flex-wrap gap-1.5">
                  {inGallery ? (
                    <>
                      <SmallButton disabled={pending || index === 0} onClick={() => move(index, index - 1)} label="Subir en la galería">↑</SmallButton>
                      <SmallButton disabled={pending || index === ids.length - 1} onClick={() => move(index, index + 1)} label="Bajar en la galería">↓</SmallButton>
                      <SmallButton disabled={pending} onClick={() => onOrder(ids.filter((id) => id !== item.id))} label="Quitar de la galería">Quitar</SmallButton>
                    </>
                  ) : (
                    <SmallButton disabled={pending || ids.length >= GALLERY_MAX} onClick={() => onOrder([...ids, item.id])} label="Agregar a la galería">+ Galería</SmallButton>
                  )}
                  <SmallButton disabled={pending} onClick={() => onDelete(item.id)} label="Eliminar foto">Eliminar</SmallButton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AltInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (alt: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <div className="flex gap-2">
      <input
        aria-label="Descripción de la foto (para lectores de pantalla)"
        placeholder="Describe la foto"
        maxLength={150}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="h-9 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2 text-body-sm text-ink"
      />
      {draft !== value ? (
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onSave(draft)}>
          Guardar
        </Button>
      ) : null}
    </div>
  );
}
