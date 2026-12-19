import { type TemplateStyle } from "../registry";
import { type InvitationMedia } from "../schema/media";
import { type RenderContext } from "./context";

/** Atributos de una foto de Storage (dos variantes, carga diferida). */
export function mediaSources(ctx: RenderContext, photo: InvitationMedia) {
  return {
    src: `${ctx.mediaBaseUrl}${photo.pathSmall}`,
    srcSet: `${ctx.mediaBaseUrl}${photo.pathSmall} 800w, ${ctx.mediaBaseUrl}${photo.pathLarge} 1600w`,
    width: photo.width,
    height: photo.height,
    loading: "lazy" as const,
    decoding: "async" as const,
  };
}

/** Fotos propias de una sección: una centrada o varias en cuadrícula. */
export function SectionPhotos({ ctx, photos = [] }: { ctx: RenderContext; photos?: InvitationMedia[] }) {
  if (photos.length === 0) return null;
  const single = photos.length === 1;
  return (
    <ul className={`grid w-full gap-3 ${single ? "max-w-sm" : "grid-cols-2"}`} data-testid="section-photos">
      {photos.map((photo, index) => (
        <li key={photo.pathSmall} className="overflow-hidden rounded-(--inv-radius)">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011) */}
          <img
            {...mediaSources(ctx, photo)}
            sizes={single ? "(min-width: 640px) 384px, 90vw" : "(min-width: 640px) 320px, 45vw"}
            alt={photo.alt ?? (single ? "Foto" : `Foto ${index + 1}`)}
            className="aspect-[4/5] h-full w-full object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

/** Foto de fondo con velo doble: el texto blanco conserva contraste AA incluso sobre una foto clara. */
export function SectionBackground({ ctx, photo }: { ctx: RenderContext; photo: InvitationMedia }) {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen de Storage ya optimizada (ADR-011) */}
      <img {...mediaSources(ctx, photo)} sizes="100vw" alt="" className="h-full w-full object-cover" />
      <div className="absolute inset-0 bg-(--inv-overlay)" />
      <div className="absolute inset-0 bg-[rgba(0,0,0,0.3)]" />
    </div>
  );
}

/**
 * Imagen predeterminada del estilo cuando la sección no tiene foto: ilustración
 * en código con los colores de la paleta. Decorativa; se apaga con los ornamentos.
 */
export function TemplateBackdrop({ kind }: { kind: TemplateStyle["ornament"] }) {
  const Art = kind === "deco" ? DecoCorner : kind === "confetti" ? ConfettiCorner : FloralCorner;
  return (
    <div aria-hidden="true" data-testid="template-backdrop" className="pointer-events-none absolute inset-0 overflow-hidden text-(--inv-decor) opacity-45">
      <Art className="absolute top-0 left-0 size-32 sm:size-52" />
      <Art className="absolute right-0 bottom-0 size-32 rotate-180 sm:size-52" />
    </div>
  );
}

type ArtProps = { className: string };
const svg = { viewBox: "0 0 200 200", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" } as const;

/** Ramas con hojas y flores que nacen de la esquina. */
function FloralCorner({ className }: ArtProps) {
  const leaf = "M0 0c8-14 24-16 32-8-6 12-20 16-32 8z";
  const petals = [0, 72, 144, 216, 288];
  const flower = (x: number, y: number, scale: number) => (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {petals.map((angle) => (
        <path key={angle} d="M0 0c-9-8-8-20 0-24 8 4 9 16 0 24z" transform={`rotate(${angle})`} fill="currentColor" fillOpacity="0.25" />
      ))}
      <circle r="4" fill="currentColor" />
    </g>
  );
  return (
    <svg {...svg} className={className}>
      <path d="M0 40C50 44 100 34 176 10M40 0c4 50-6 100-30 176M0 0c40 30 70 60 96 104" />
      {[
        [70, 40, -50], [104, 32, 20], [134, 24, -50], [40, 70, 130], [32, 104, 40], [24, 134, 130], [62, 56, 0], [78, 80, 70],
      ].map(([x, y, angle]) => (
        <path key={`${x}-${y}`} d={leaf} transform={`translate(${x} ${y}) rotate(${angle})`} fill="currentColor" fillOpacity="0.2" />
      ))}
      {flower(44, 44, 1.1)}
      {flower(98, 106, 0.7)}
      {flower(164, 14, 0.55)}
      {flower(14, 164, 0.55)}
    </svg>
  );
}

/** Abanico y filetes art déco. */
function DecoCorner({ className }: ArtProps) {
  return (
    <svg {...svg} className={className}>
      {[40, 64, 88, 112].map((radius) => (
        <path key={radius} d={`M${radius} 0A${radius} ${radius} 0 0 1 0 ${radius}`} />
      ))}
      {[15, 30, 45, 60, 75].map((angle) => (
        <path key={angle} d="M40 0H112" transform={`rotate(${angle})`} />
      ))}
      <path d="M128 12H196M12 128V196M128 20H176M20 128V176" />
      <path d="M92 92l8-8 8 8-8 8z" fill="currentColor" fillOpacity="0.4" />
    </svg>
  );
}

/** Confeti y estrellas que se dispersan desde la esquina. */
function ConfettiCorner({ className }: ArtProps) {
  return (
    <svg {...svg} className={className}>
      <path d="M14 60c16-10 26 8 42-4M60 14c-8 14 10 22 0 38M96 60c12-8 18 6 30-2" />
      {[[30, 24, 5], [84, 34, 3.5], [40, 96, 4], [120, 22, 3], [22, 134, 3], [76, 84, 4.5], [156, 12, 2.5], [12, 172, 2.5], [112, 96, 2.5]].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />
      ))}
      {[[104, 46, 1], [52, 70, 1.2], [60, 128, 0.8], [148, 40, 0.8]].map(([x, y, scale]) => (
        <path key={`${x}-${y}`} d="M0-10l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" transform={`translate(${x} ${y}) scale(${scale})`} fill="currentColor" fillOpacity="0.5" />
      ))}
      {[[18, 92, 20], [92, 12, -30], [132, 66, 45], [66, 108, -15]].map(([x, y, angle]) => (
        <rect key={`${x}-${y}`} x="-6" y="-2.5" width="12" height="5" rx="1" transform={`translate(${x} ${y}) rotate(${angle})`} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
}
