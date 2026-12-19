import { type ReactNode } from "react";
import { type TemplateStyle } from "../registry";

/** Contenedor estándar de sección: ancho de lectura y espaciado del tema. */
export function SectionShell({
  id,
  title,
  alt = false,
  wide = false,
  ornament,
  backdrop,
  onPhoto = false,
  children,
}: {
  id: string;
  title?: string;
  alt?: boolean;
  wide?: boolean;
  ornament: TemplateStyle["ornament"] | null;
  /** Fondo decorativo o foto, detrás del contenido. */
  backdrop?: ReactNode;
  /** El fondo es una foto con velo: texto en blanco. */
  onPhoto?: boolean;
  children: ReactNode;
}) {
  const headingId = `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={`inv-section scroll-mt-4 px-5 ${alt ? "inv-alt" : ""} ${backdrop ? "relative" : ""} ${onPhoto ? "text-white" : ""}`}
    >
      {backdrop}
      <div className={`relative mx-auto flex flex-col items-center gap-8 text-center ${wide ? "max-w-[960px]" : "max-w-[640px]"}`}>
        {title ? (
          <header className="flex flex-col items-center gap-4">
            {ornament ? <Ornament kind={ornament} /> : null}
            <h2 id={headingId} className="inv-display inv-heading text-[2rem] leading-tight text-balance sm:text-[2.25rem]">
              {title}
            </h2>
          </header>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** Texto de usuario con saltos de línea (texto plano: React lo escapa). */
export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return <p className={`max-w-[34em] whitespace-pre-line text-pretty ${className}`}>{text}</p>;
}

/** Ornamentos SVG por plantilla (decorativos, sin información). */
export function Ornament({ kind }: { kind: TemplateStyle["ornament"] }) {
  const common = {
    "aria-hidden": true,
    className: "h-6 w-36 text-(--inv-decor)",
    viewBox: "0 0 144 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1,
  } as const;
  if (kind === "deco") {
    return (
      <svg {...common}>
        <path d="M0 12h60M84 12h60" />
        <path d="M72 4l8 8-8 8-8-8z" />
        <path d="M72 8l4 4-4 4-4-4z" />
      </svg>
    );
  }
  if (kind === "confetti") {
    return (
      <svg {...common} strokeWidth={1.5}>
        <path d="M30 12l4-6M46 6l-2 8M58 12h8M78 14l4-8M94 6l2 8M110 12l6-4" />
        <circle cx="72" cy="12" r="3" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M8 12h48M88 12h48" />
      <path d="M72 20c-6-4-10-8-10-12a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-4 8-10 12z" />
      <path d="M56 12c-4-4-8-4-12-2M88 12c4-4 8-4 12-2" />
    </svg>
  );
}

/** Enlace con apariencia de botón del tema (siempre https externo, sin referer). */
export function ExternalButton({
  href,
  children,
  variant = "solid",
}: {
  href: string;
  children: ReactNode;
  variant?: "solid" | "outline";
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={`inv-button ${variant === "outline" ? "inv-button-outline" : ""}`}
    >
      {children}
    </a>
  );
}
