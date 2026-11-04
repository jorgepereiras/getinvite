"use client";

import { type TemplateManifest } from "@/templates/registry";
import { contrastRatio, type ThemeConfig } from "@/templates/schema/theme";
import { Toggle } from "./fields";

/**
 * Diseño: SOLO valores del catálogo de la plantilla (paletas, combinaciones
 * tipográficas, ornamentos) y un color de acento validado por contraste.
 */
export function DesignPanel({
  template,
  theme,
  onChange,
}: {
  template: TemplateManifest;
  theme: ThemeConfig;
  onChange: (theme: ThemeConfig) => void;
}) {
  const palette = template.palettes.find((p) => p.id === theme.paletteId) ?? template.palettes[0]!;
  const accent = theme.accent;
  const accentOk = accent
    ? contrastRatio(accent, palette.accentContrast) >= 4.5 && contrastRatio(accent, palette.bg) >= 3
    : true;

  return (
    <div className="flex flex-col gap-8">
      <p className="text-body-sm text-ink-muted">
        Plantilla <strong className="text-ink">{template.name}</strong>. Para cambiarla, ve a Ajustes → Diseño.
      </p>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-subtitle font-semibold text-ink">Paleta de colores</legend>
        <div className="grid grid-cols-2 gap-3">
          {template.palettes.map((option) => {
            const selected = option.id === palette.id;
            return (
              <label key={option.id} className={`flex cursor-pointer flex-col gap-2 rounded-md border-2 p-2 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne ${selected ? "border-primary bg-primary-soft" : "border-line"}`}>
                <input
                  type="radio"
                  name="palette"
                  className="sr-only"
                  checked={selected}
                  onChange={() => onChange({ ...theme, paletteId: option.id, accent: undefined })}
                />
                <span className="flex h-8 overflow-hidden rounded-sm" aria-hidden="true">
                  {[option.bg, option.surfaceAlt, option.decor, option.accent, option.text].map((color) => (
                    <span key={color} className="flex-1" style={{ backgroundColor: color }} />
                  ))}
                </span>
                <span className="text-body-sm font-semibold text-ink">{option.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-subtitle font-semibold text-ink">Color de acento</span>
        <p className="text-caption text-ink-muted">Botones y detalles. Debe leerse bien sobre el fondo.</p>
        <div className="flex items-center gap-3">
          <input
            type="color"
            aria-label="Color de acento"
            value={accent ?? palette.accent}
            onChange={(event) => onChange({ ...theme, accent: event.target.value.toUpperCase() })}
            className="h-11 w-16 cursor-pointer rounded-md border border-line-strong bg-surface"
          />
          <span className="font-mono text-body-sm text-ink">{accent ?? palette.accent}</span>
          {accent ? (
            <button type="button" onClick={() => onChange({ ...theme, accent: undefined })} className="text-body-sm font-semibold text-primary underline-offset-4 hover:underline">
              Usar el de la paleta
            </button>
          ) : null}
        </div>
        {!accentOk ? (
          <p role="alert" className="text-body-sm text-danger">
            Ese color no tiene suficiente contraste: se usará el de la paleta. Prueba un tono más oscuro.
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-subtitle font-semibold text-ink">Tipografía</legend>
        {template.fontPairings.map((pairing) => {
          const selected = (theme.fontPairingId ?? template.fontPairings[0]?.id) === pairing.id;
          return (
            <label key={pairing.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border-2 px-4 py-3 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne ${selected ? "border-primary bg-primary-soft" : "border-line"}`}>
              <input type="radio" name="fonts" className="sr-only" checked={selected} onChange={() => onChange({ ...theme, fontPairingId: pairing.id })} />
              <span className="font-semibold text-ink">{pairing.name}</span>
              <span className="text-[1.375rem] text-ink" style={{ fontFamily: `var(--font-${pairing.accent ?? pairing.display})` }} aria-hidden="true">
                Aa
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex flex-col gap-4">
        <span className="text-subtitle font-semibold text-ink">Detalles</span>
        <Toggle label="Ornamentos decorativos" checked={theme.ornaments} onChange={(ornaments) => onChange({ ...theme, ornaments })} />
        {template.style.heroLayout === "framed" ? (
          <Toggle label="Foto de portada en blanco y negro" checked={theme.monochromeCover} onChange={(monochromeCover) => onChange({ ...theme, monochromeCover })} />
        ) : null}
      </div>
    </div>
  );
}
