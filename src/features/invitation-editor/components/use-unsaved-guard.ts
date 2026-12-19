"use client";

import { useRouter } from "next/navigation";
import { type RefObject, useEffect } from "react";

const FORM_MESSAGE = "Hay datos sin guardar en este formulario. ¿Salir sin guardarlos?";
const DRAFT_MESSAGE = "No pudimos guardar tus últimos cambios. ¿Salir y perderlos?";

/**
 * ¿Hay algo escrito y sin enviar en un formulario del panel (ajustes, programa,
 * lugares, regalos)? Se compara con el valor inicial de cada campo; los campos
 * controlados declaran el suyo en `data-initial`.
 */
export function hasPendingForm(container: HTMLElement | null): boolean {
  if (!container) return false;
  return [...container.querySelectorAll("form")].some((form) =>
    [...form.elements].some((element) => {
      if (element instanceof HTMLInputElement) {
        if (element.type === "hidden" || element.type === "file") return false;
        if (element.type === "checkbox" || element.type === "radio") return element.checked !== element.defaultChecked;
        return element.value !== element.defaultValue;
      }
      if (element instanceof HTMLTextAreaElement) return element.value !== (element.dataset.initial ?? element.defaultValue);
      if (element instanceof HTMLSelectElement) {
        const initial = [...element.options].find((option) => option.defaultSelected) ?? element.options[0];
        return element.value !== (initial?.value ?? "");
      }
      return false;
    }),
  );
}

/** Pregunta antes de abandonar un formulario a medias. `true` = se puede continuar. */
export function confirmLeaveForm(container: HTMLElement | null): boolean {
  return !hasPendingForm(container) || window.confirm(FORM_MESSAGE);
}

/**
 * Evita perder cambios al salir del editor:
 * - Enlaces internos: guarda el borrador pendiente y después navega; solo pregunta
 *   si no se pudo guardar o si hay un formulario a medias.
 * - Cerrar o recargar la pestaña: aviso del navegador.
 */
export function useUnsavedGuard({
  dirty,
  flush,
  container,
}: {
  dirty: boolean;
  flush: () => Promise<boolean>;
  container: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty && !hasPendingForm(container.current)) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      const stop = () => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      if (!confirmLeaveForm(container.current)) return stop();
      if (!dirty) return;
      stop();
      void flush().then((ok) => {
        if (ok || window.confirm(DRAFT_MESSAGE)) router.push(url.pathname + url.search + url.hash);
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [container, dirty, flush, router]);
}
