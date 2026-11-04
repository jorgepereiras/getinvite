"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Spinner } from "@/components/ui/spinner";
import { type ActionResult } from "@/lib/errors/action-result";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { EditorMedia } from "../data";
import { SmallButton } from "./fields";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024; // antes de optimizar
const VARIANTS = [1600, 800] as const;

type MediaActions = {
  register: (input: unknown) => Promise<ActionResult<{ mediaId: string }>>;
  setCover: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  setGallery: (input: unknown) => Promise<ActionResult>;
  updateAlt: (input: unknown) => Promise<ActionResult>;
  remove: (input: unknown) => Promise<ActionResult<{ version: number | null }>>;
};

/** Redimensiona en el navegador a WebP (ADR-011): sin dependencias. */
async function toWebpVariants(file: File) {
  const bitmap = await createImageBitmap(file);
  const results: { size: number; blob: Blob; width: number; height: number }[] = [];
  for (const size of VARIANTS) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob || blob.type !== "image/webp") throw new Error("webp");
    results.push({ size, blob, width, height });
  }
  bitmap.close();
  return results;
}

/**
 * Fotos del evento (F-08): subir, portada, galería (orden), texto alternativo y eliminar.
 * Mode "cover" (Portada) o "gallery" (Galería).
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
  const [uploading, setUploading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const used = media.reduce((sum, item) => sum + item.bytes, 0);
  const gallery = media.filter((item) => item.galleryPosition !== null).sort((a, b) => (a.galleryPosition ?? 0) - (b.galleryPosition ?? 0));

  const run = (task: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await task();
      setMessage(result.ok ? { tone: "success", text: result.message ?? "Listo." } : { tone: "danger", text: result.error.message });
      if (result.ok) router.refresh();
    });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setMessage(null);
    const supabase = createSupabaseBrowserClient();
    for (const file of Array.from(files)) {
      if (!ACCEPTED.includes(file.type) || file.size > MAX_ORIGINAL_BYTES) {
        setMessage({ tone: "danger", text: `${file.name}: usa JPG, PNG o WebP de hasta 20 MB.` });
        continue;
      }
      setUploading(file.name);
      try {
        const mediaId = crypto.randomUUID();
        const variants = await toWebpVariants(file);
        for (const variant of variants) {
          const path = `org/${organizationId}/event/${eventId}/${mediaId}-${variant.size}.webp`;
          const { error } = await supabase.storage
            .from("event-media")
            .upload(path, variant.blob, { contentType: "image/webp", upsert: false });
          if (error) throw new Error(error.message);
        }
        const large = variants[0]!;
        const result = await actions.register({ eventId, mediaId, width: large.width, height: large.height });
        if (!result.ok) {
          setMessage({ tone: "danger", text: result.error.message });
          continue;
        }
        if (mode === "cover") {
          const cover = await actions.setCover({ eventId, mediaId });
          if (cover.ok) onVersion(cover.data.version);
        } else {
          await actions.setGallery({ eventId, mediaIds: [...gallery.map((item) => item.id), mediaId].slice(0, 20) });
        }
        setMessage({ tone: "success", text: "Foto agregada." });
      } catch {
        setMessage({ tone: "danger", text: `${file.name}: no pudimos subir la foto. Intenta de nuevo.` });
      } finally {
        setUploading(null);
      }
    }
    router.refresh();
  }

  const selectable = mode === "cover" ? media : media;

  return (
    <div className="flex flex-col gap-4 rounded-md border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-sm font-semibold text-ink">{mode === "cover" ? "Foto de portada" : "Fotos de la galería"}</span>
        <span className="text-caption text-ink-muted">
          {(used / 1_048_576).toFixed(1)} de {Math.round(quotaBytes / 1_048_576)} MB
        </span>
      </div>

      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed border-line-strong bg-surface p-4 text-center text-body-sm has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne">
        <input type="file" accept={ACCEPTED.join(",")} multiple={mode === "gallery"} className="sr-only" disabled={Boolean(uploading)} onChange={(event) => { void upload(event.target.files); event.target.value = ""; }} />
        {uploading ? (
          <span className="flex items-center gap-2 text-ink-muted">
            <Spinner /> Optimizando y subiendo {uploading}…
          </span>
        ) : (
          <>
            <span className="font-semibold text-primary">Subir {mode === "cover" ? "foto" : "fotos"}</span>
            <span className="text-caption text-ink-muted">JPG, PNG o WebP. Se optimizan automáticamente.</span>
          </>
        )}
      </label>

      {message ? <InlineAlert tone={message.tone} title={message.text} /> : null}

      {mode === "cover" ? (
        <ul className="grid grid-cols-3 gap-2">
          {selectable.map((item) => {
            const isCover = item.id === coverMediaId;
            return (
              <li key={item.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(async () => { const r = await actions.setCover({ eventId, mediaId: isCover ? null : item.id }); if (r.ok) onVersion(r.data.version); return r; })}
                  aria-pressed={isCover}
                  className={`overflow-hidden rounded-md border-2 ${isCover ? "border-primary" : "border-transparent"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
                  <img src={`${mediaBaseUrl}${item.pathSmall}`} alt={item.alt ?? "Foto"} className="aspect-square w-full object-cover" />
                </button>
                <span className="text-caption text-ink-muted">{isCover ? "★ Portada" : "Usar como portada"}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <GalleryList
          media={media}
          gallery={gallery}
          mediaBaseUrl={mediaBaseUrl}
          pending={pending}
          onOrder={(ids) => run(() => actions.setGallery({ eventId, mediaIds: ids }))}
          onAlt={(mediaId, alt) => run(() => actions.updateAlt({ eventId, mediaId, alt }))}
          onDelete={(mediaId) => {
            if (!window.confirm("¿Eliminar esta foto? Se quitará de la portada y de la galería.")) return;
            run(async () => { const r = await actions.remove({ eventId, mediaId }); if (r.ok && r.data.version) onVersion(r.data.version); return r; });
          }}
        />
      )}
    </div>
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
      <p className="text-caption text-ink-muted">En la galería: {gallery.length} de 20</p>
      <ul className="flex flex-col gap-2">
        {[...gallery, ...others].map((item) => {
          const index = ids.indexOf(item.id);
          const inGallery = index >= 0;
          return (
            <li key={item.id} className="flex gap-3 rounded-md border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
              <img src={`${mediaBaseUrl}${item.pathSmall}`} alt="" className="size-16 shrink-0 rounded-sm object-cover" />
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
                    <SmallButton disabled={pending || ids.length >= 20} onClick={() => onOrder([...ids, item.id])} label="Agregar a la galería">+ Galería</SmallButton>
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

function AltInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (alt: string) => void }) {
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
