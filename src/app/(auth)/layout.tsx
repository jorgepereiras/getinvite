import { type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";

/**
 * Composición de las pantallas de acceso (screen-specifications.md P-01 a P-04):
 * escritorio dividido (panel de marca + formulario); móvil con franja superior.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside
        aria-label="getinvite"
        className="relative flex shrink-0 flex-col justify-between overflow-hidden bg-primary px-6 py-8 text-white lg:w-[55%] lg:px-16 lg:py-14"
      >
        <Decoration />
        <Wordmark size="md" withSlogan className="relative lg:hidden" />
        <Wordmark size="lg" withSlogan className="relative hidden lg:inline-flex" />
        <blockquote className="relative mt-16 hidden max-w-md font-display text-display-md font-medium text-balance italic lg:block">
          “Cada detalle de tu celebración, en un solo lugar.”
        </blockquote>
      </aside>

      <main id="contenido" className="flex flex-1 items-start justify-center bg-paper px-4 py-10 sm:px-6 lg:items-center lg:py-16">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}

/** Ornamento decorativo (filetes champagne), sin información. */
function Decoration() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute -right-24 -bottom-24 h-[420px] w-[420px] text-champagne opacity-40"
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.6"
    >
      <circle cx="100" cy="100" r="96" />
      <circle cx="100" cy="100" r="78" />
      <circle cx="100" cy="100" r="60" />
      <path d="M100 4v192M4 100h192" strokeDasharray="2 4" />
    </svg>
  );
}
