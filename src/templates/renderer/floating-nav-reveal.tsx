"use client";

import { type ReactNode, useSyncExternalStore } from "react";

/**
 * Muestra la navegación flotante solo después de la portada
 * (invitation-themes.md §1.1). Sin JavaScript queda visible: degradación segura.
 */
function subscribe(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  window.addEventListener("resize", callback);
  return () => {
    window.removeEventListener("scroll", callback);
    window.removeEventListener("resize", callback);
  };
}
const getSnapshot = () => window.scrollY > window.innerHeight * 0.6;
const getServerSnapshot = () => true;

export function FloatingNavReveal({ children }: { children: ReactNode }) {
  const visible = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <nav
      aria-label="Ir a"
      aria-hidden={visible ? undefined : true}
      inert={!visible}
      className={`fixed inset-x-0 bottom-4 z-20 flex justify-center px-4 pb-[env(safe-area-inset-bottom)] transition-all duration-200 motion-reduce:transition-none ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      {children}
    </nav>
  );
}
