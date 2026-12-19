"use client";

import { useState } from "react";
import { type Video, videoEmbedUrl } from "../schema/links";

/**
 * Video externo que se carga SOLO al tocarlo: antes no hay ninguna petición a
 * YouTube o Vimeo (privacidad del invitado y peso de la página).
 */
export function VideoPlayer({ video, title }: { video: Video; title: string }) {
  const [playing, setPlaying] = useState(false);
  const provider = video.provider === "youtube" ? "YouTube" : "Vimeo";
  const shape = video.vertical ? "aspect-[9/16] max-w-xs" : "aspect-video";

  return (
    <div className={`w-full overflow-hidden rounded-(--inv-radius) border border-(--inv-line) bg-(--inv-surface) ${shape}`}>
      {playing ? (
        <iframe
          src={videoEmbedUrl(video)}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          // YouTube exige saber el sitio; solo se envía el dominio, nunca el enlace personal.
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          className="h-full w-full border-0"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-4 p-6">
          <span aria-hidden="true" className="grid size-18 place-items-center rounded-full bg-(--inv-accent) text-(--inv-accent-contrast)">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          <span className="text-[1.125rem] font-semibold">Ver video</span>
          <span className="inv-muted text-[0.875rem]">Se reproduce desde {provider}</span>
        </button>
      )}
    </div>
  );
}
