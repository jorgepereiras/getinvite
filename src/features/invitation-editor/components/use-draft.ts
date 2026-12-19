"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ActionResult } from "@/lib/errors/action-result";
import { type Draft, fingerprint, savable, sectionErrors } from "../domain/draft";

const SAVE_DELAY_MS = 1000;
/** Escribir seguido en la misma parte cuenta como un solo paso de "Deshacer". */
const UNDO_GROUP_MS = 1200;
const UNDO_LIMIT = 60;

export type DraftProblem = { kind: "conflict" | "error"; message: string };

type Saved = { draft: Draft; print: string; version: number };

/**
 * Borrador con guardado automático y deshacer (ADR-036).
 *
 * - Un solo guardado a la vez; lo escrito mientras tanto se guarda después.
 * - Control de versión: si OTRA persona cambió el contenido, el guardado se detiene
 *   y se avisa. Los cambios propios que suben la versión por otra vía (portada,
 *   ajustes) se reconocen porque el contenido guardado sigue siendo el mismo.
 */
export function useDraft({
  server,
  serverVersion,
  save,
  setTemplate,
  eventId,
}: {
  /** Borrador según la última lectura del servidor (referencia nueva en cada lectura). */
  server: Draft;
  serverVersion: number;
  eventId: string;
  save: (input: unknown) => Promise<ActionResult<{ version: number }>>;
  setTemplate: (input: unknown) => Promise<ActionResult<{ version: number }>>;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(server);
  const [version, setVersion] = useState(serverVersion);
  const [savedPrint, setSavedPrint] = useState(() => fingerprint(server));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<DraftProblem | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  const current = useRef(server);
  const saved = useRef<Saved>({ draft: server, print: savedPrint, version: serverVersion });
  const running = useRef<Promise<boolean> | null>(null);
  const history = useRef<Draft[]>([]);
  const lastChange = useRef({ key: "", at: 0 });
  const conflicted = useRef(false);
  const forceServer = useRef(false);

  const show = useCallback((next: Draft) => {
    current.current = next;
    setDraft(next);
  }, []);

  const markSaved = useCallback((next: Saved) => {
    saved.current = next;
    setSavedPrint(next.print);
    setVersion(next.version);
  }, []);

  /** Guarda todo lo pendiente. `true` si el borrador quedó guardado por completo. */
  const flush = useCallback((): Promise<boolean> => {
    if (running.current) return running.current;
    const run = async () => {
      while (!conflicted.current) {
        const next = savable(current.current, saved.current.draft);
        const print = fingerprint(next);
        if (print === saved.current.print) return fingerprint(current.current) === print;
        setSaving(true);
        let failure: DraftProblem | null = null;
        try {
          if (next.templateId !== saved.current.draft.templateId) {
            const result = await setTemplate({ eventId, version: saved.current.version, templateId: next.templateId });
            if (result.ok) {
              const draftNow = { ...saved.current.draft, templateId: next.templateId };
              markSaved({ draft: draftNow, print: fingerprint(draftNow), version: result.data.version });
            } else {
              failure = { kind: result.error.code === "CONFLICT" ? "conflict" : "error", message: result.error.message };
            }
          }
          if (!failure) {
            const result = await save({
              eventId,
              version: saved.current.version,
              theme: next.theme,
              sections: next.sections,
            });
            if (result.ok) markSaved({ draft: next, print, version: result.data.version });
            else failure = { kind: result.error.code === "CONFLICT" ? "conflict" : "error", message: result.error.message };
          }
        } catch {
          failure = { kind: "error", message: "No pudimos guardar. Revisa tu conexión a internet." };
        }
        if (failure?.kind === "conflict") {
          // Puede ser un cambio propio (portada, ajustes) que llegó antes: se comprueba con
          // una lectura nueva; si el contenido es el mismo, el guardado continúa solo.
          conflicted.current = true;
          router.refresh();
        }
        setProblem(failure);
        if (failure) return false;
      }
      return false;
    };
    const promise = run().finally(() => {
      running.current = null;
      setSaving(false);
    });
    running.current = promise;
    return promise;
  }, [eventId, markSaved, router, save, setTemplate]);

  const change = useCallback(
    (key: string, update: (draft: Draft) => Draft) => {
      const previous = current.current;
      const next = update(previous);
      if (next === previous) return;
      const now = Date.now();
      if (key !== lastChange.current.key || now - lastChange.current.at > UNDO_GROUP_MS) {
        history.current = [...history.current, previous].slice(-UNDO_LIMIT);
        setCanUndo(true);
      }
      lastChange.current = { key, at: now };
      show(next);
    },
    [show],
  );

  const undo = useCallback(() => {
    const previous = history.current.at(-1);
    if (!previous) return;
    history.current = history.current.slice(0, -1);
    lastChange.current = { key: "", at: 0 };
    setCanUndo(history.current.length > 0);
    show(previous);
  }, [show]);

  /** Descarta lo local y carga la versión del servidor (tras un conflicto). */
  const reload = useCallback(() => {
    forceServer.current = true;
    router.refresh();
  }, [router]);

  /** Versión devuelta por una acción propia que también actualiza el evento (portada). */
  const acceptVersion = useCallback(
    (next: number) => {
      if (next === saved.current.version + 1) markSaved({ ...saved.current, version: next });
    },
    [markSaved],
  );

  // Llegó una lectura nueva del servidor.
  useEffect(() => {
    if (saving) return;
    const adopt = () => {
      const print = fingerprint(server);
      if (!forceServer.current) {
        if (serverVersion <= saved.current.version) return;
        if (print === saved.current.print) {
          markSaved({ ...saved.current, version: serverVersion });
          if (conflicted.current) {
            conflicted.current = false;
            setProblem(null);
            void flush();
          }
          return;
        }
        // Otra persona cambió el contenido y aquí hay cambios pendientes: lo detectará el guardado.
        if (fingerprint(current.current) !== saved.current.print) return;
      }
      forceServer.current = false;
      conflicted.current = false;
      history.current = [];
      setCanUndo(false);
      setProblem(null);
      markSaved({ draft: server, print, version: serverVersion });
      show(server);
    };
    adopt();
  }, [flush, markSaved, saving, server, serverVersion, show]);

  // Guardado automático al dejar de escribir.
  useEffect(() => {
    if (fingerprint(draft) === saved.current.print) return;
    const timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, flush]);

  // Al cambiar de aplicación o salir con el botón Atrás, guarda sin esperar.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      void flush();
    };
  }, [flush]);

  const errors = useMemo(() => sectionErrors(draft.sections), [draft.sections]);
  const dirty = useMemo(() => fingerprint(draft) !== savedPrint, [draft, savedPrint]);

  return { draft, version, errors, dirty, saving, problem, canUndo, change, undo, flush, reload, acceptVersion };
}
