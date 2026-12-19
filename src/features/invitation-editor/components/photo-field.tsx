"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EditorMedia } from "../data";
import { SmallButton } from "./fields";
import { type MediaActions, UploadDropzone, UploadQueue } from "./media-panel";
import { useMediaUploads } from "./use-media-uploads";

export type PhotoLibrary = {
  organizationId: string;
  eventId: string;
  media: EditorMedia[];
  mediaBaseUrl: string;
  register: MediaActions["register"];
};

/**
 * Una foto dentro de un formulario (persona, lugar): subir una nueva o elegir
 * una del evento. La foto queda en el evento al subirla; se asigna al guardar.
 */
export function PhotoField({
  label,
  initial,
  library,
  onBusy,
}: {
  label: string;
  initial: string | null;
  library: PhotoLibrary;
  /** Mientras sube una foto no conviene enviar el formulario. */
  onBusy: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [mediaId, setMediaId] = useState(initial);
  const selected = library.media.find((item) => item.id === mediaId);
  const others = library.media.filter((item) => item.id !== mediaId);

  const uploads = useMediaUploads({
    organizationId: library.organizationId,
    eventId: library.eventId,
    register: library.register,
    onUploaded: async (ids) => {
      setMediaId(ids.at(-1) ?? null);
      router.refresh();
    },
  });

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2.5">
      <span className="font-semibold text-ink">{label}</span>
      <input type="hidden" name="mediaId" value={mediaId ?? ""} />
      {mediaId ? (
        <div className="flex items-center gap-3">
          {selected ? (
            // eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage
            <img src={`${library.mediaBaseUrl}${selected.pathSmall}`} alt={selected.alt ?? "Foto elegida"} className="size-20 rounded-md object-cover" />
          ) : (
            <span className="text-body-sm text-ink-muted">Foto lista</span>
          )}
          <SmallButton onClick={() => setMediaId(null)} label="Quitar foto">
            Quitar foto
          </SmallButton>
        </div>
      ) : (
        <UploadDropzone
          multiple={false}
          busy={uploads.busy}
          disabled={false}
          onFiles={(files) => {
            onBusy(true);
            void uploads.upload(files).finally(() => onBusy(false));
          }}
        />
      )}
      <UploadQueue items={uploads.items} onDismiss={uploads.dismiss} />
      {others.length > 0 ? (
        <details>
          <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-primary">Usar una foto de tu evento</summary>
          <ul className="grid grid-cols-4 gap-2">
            {others.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={uploads.busy}
                  onClick={() => setMediaId(item.id)}
                  aria-label={item.alt ? `Usar esta foto: ${item.alt}` : "Usar esta foto"}
                  className="block w-full overflow-hidden rounded-md border-2 border-transparent hover:border-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Storage */}
                  <img src={`${library.mediaBaseUrl}${item.pathSmall}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
