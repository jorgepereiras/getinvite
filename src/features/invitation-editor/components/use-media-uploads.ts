"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type ActionResult } from "@/lib/errors/action-result";
import { MEDIA_MIME } from "@/lib/media/image-file";
import { ImageFileError, optimizeImage } from "@/lib/media/optimize-image";
import { MEDIA_BUCKET, MEDIA_CACHE_SECONDS, mediaObjectPaths } from "@/lib/media/storage-paths";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export type UploadStatus = "optimizing" | "uploading" | "verifying" | "done" | "error";
export type UploadItem = { key: string; name: string; previewUrl: string; status: UploadStatus; message?: string };

export const UPLOAD_STATUS_LABEL: Record<UploadStatus, string> = {
  optimizing: "Optimizando…",
  uploading: "Subiendo…",
  verifying: "Verificando…",
  done: "Lista",
  error: "No se subió",
};

/**
 * Cola de subida (ADR-030): por archivo, vista previa local y estados
 * optimizando → subiendo → verificando → lista | error. Procesa en serie para
 * no agotar la memoria del teléfono. `onUploaded` recibe los ids registrados.
 */
export function useMediaUploads({
  organizationId,
  eventId,
  register,
  onUploaded,
}: {
  organizationId: string;
  eventId: string;
  register: (input: unknown) => Promise<ActionResult<{ mediaId: string }>>;
  onUploaded: (mediaIds: string[]) => Promise<void>;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const patch = (key: string, next: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...next } : item)));

  const dismiss = useCallback((key: string) => {
    setItems((current) => {
      const item = current.find((entry) => entry.key === key);
      if (item) {
        URL.revokeObjectURL(item.previewUrl);
        urls.current.delete(item.previewUrl);
      }
      return current.filter((entry) => entry.key !== key);
    });
  }, []);

  const uploadOne = useCallback(
    async (file: File, key: string): Promise<string | null> => {
      try {
        const { format, variants } = await optimizeImage(file);
        patch(key, { status: "uploading" });
        const mediaId = crypto.randomUUID();
        const paths = mediaObjectPaths(organizationId, eventId, mediaId, format);
        const storage = createSupabaseBrowserClient().storage.from(MEDIA_BUCKET);
        for (const variant of variants) {
          const { error } = await storage.upload(variant.side === 1600 ? paths.large : paths.small, variant.blob, {
            contentType: MEDIA_MIME[format],
            cacheControl: MEDIA_CACHE_SECONDS,
            upsert: false,
          });
          if (error) {
            await storage.remove([paths.large, paths.small]);
            throw new ImageFileError(
              /exceed|maximum|size/i.test(error.message)
                ? "La foto supera el tamaño permitido."
                : "No pudimos subir la foto. Revisa tu conexión e intenta de nuevo.",
            );
          }
        }
        patch(key, { status: "verifying" });
        const result = await register({ eventId, mediaId, format });
        if (!result.ok) throw new ImageFileError(result.error.message);
        patch(key, { status: "done" });
        return mediaId;
      } catch (error) {
        const message = error instanceof ImageFileError ? error.message : "No pudimos procesar la foto. Intenta de nuevo.";
        patch(key, { status: "error", message });
        return null;
      }
    },
    [organizationId, eventId, register],
  );

  const upload = useCallback(
    async (files: File[]) => {
      const queued = files.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        urls.current.add(previewUrl);
        return { file, item: { key: crypto.randomUUID(), name: file.name, previewUrl, status: "optimizing" as const } };
      });
      setItems((current) => [...current, ...queued.map((entry) => entry.item)]);
      const uploaded: string[] = [];
      for (const { file, item } of queued) {
        const mediaId = await uploadOne(file, item.key);
        if (mediaId) uploaded.push(mediaId);
      }
      if (uploaded.length) await onUploaded(uploaded);
      // Las terminadas ya aparecen en la lista de fotos: se quitan de la cola.
      queued.forEach(({ item }) => setItems((current) => {
        const entry = current.find((candidate) => candidate.key === item.key);
        if (entry?.status !== "done") return current;
        URL.revokeObjectURL(entry.previewUrl);
        urls.current.delete(entry.previewUrl);
        return current.filter((candidate) => candidate.key !== item.key);
      }));
    },
    [uploadOne, onUploaded],
  );

  const busy = items.some((item) => item.status !== "done" && item.status !== "error");
  return { items, upload, dismiss, busy };
}
