"use client";

import { type ReactNode } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { type FontKey, type TemplateManifest } from "@/templates/registry";
import { contrastRatio, type ThemeConfig } from "@/templates/schema/theme";
import { EditorIcon, GLYPH } from "./editor-icons";
import { MoreOptions, PanelHeading, Toggle } from "./fields";

const STYLE_HINT: Record<TemplateManifest["id"], string> = {
  romantic: "Suave y floral",
  elegant: "Sobrio y dorado",
  celebration: "Alegre y festivo",
};

const font = (key: FontKey) => ({ fontFamily: `var(--font-${key})` });

/**
 * Diseño: SOLO valores del catálogo (estilo, colores, letra, adornos) y un
 * color de botones validado por contraste. No toca textos ni fotos.
 */
export function DesignPanel({
  templates,
  template,
  theme,
  sampleName,
  fontClassName,
  onTemplate,
  onChange,
}: {
  /** Estilos disponibles para el tipo de evento. */
  templates: TemplateManifest[];
  template: TemplateManifest;
  theme: ThemeConfig;
  sampleName: string;
  /** Variables de las fuentes de todos los estilos, para las muestras. */
  fontClassName: string;
  onTemplate: (id: TemplateManifest["id"]) => void;
  onChange: (key: string, theme: ThemeConfig) => void;
}) {
  const palette = template.palettes.find((p) => p.id === theme.paletteId) ?? template.palettes[0]!;
  const pairingId = template.fontPairings.find((p) => p.id === theme.fontPairingId)?.id ?? template.fontPairings[0]?.id;
  const accent = theme.accent;
  const accentOk = accent
    ? contrastRatio(accent, palette.accentContrast) >= 4.5 && contrastRatio(accent, palette.bg) >= 3
    : true;

  return (
    <div className={`flex flex-col gap-7 ${fontClassName}`}>
      <PanelHeading title="Diseño" description="Cómo se ve tu invitación. Tus textos y fotos no cambian." />

      <OptionGroup legend="Estilo">
        {templates.map((option) => {
          const sample = option.palettes[0]!;
          const pairing = option.fontPairings[0]!;
          return (
            <Option key={option.id} name="template" value={option.id} checked={option.id === template.id} onSelect={() => onTemplate(option.id)} label={option.name} hint={STYLE_HINT[option.id]}>
              <span className="flex h-36 flex-col items-center justify-center gap-3.5 px-2" style={{ backgroundColor: sample.bg, color: sample.text }}>
                <span className="line-clamp-1 text-[1.625rem] leading-tight" style={font(pairing.accent ?? pairing.display)}>
                  {sampleName}
                </span>
                <Dots colors={[sample.surfaceAlt, sample.decor, sample.accent]} />
              </span>
            </Option>
          );
        })}
      </OptionGroup>

      <OptionGroup legend="Colores">
        {template.palettes.map((option) => (
          <Option key={option.id} name="palette" value={option.id} checked={option.id === palette.id} onSelect={() => onChange("palette", { ...theme, paletteId: option.id, accent: undefined })} label={option.name}>
            <span className="flex h-20 items-center justify-center" style={{ backgroundColor: option.bg }}>
              <Dots colors={[option.surfaceAlt, option.decor, option.accent, option.text]} />
            </span>
          </Option>
        ))}
      </OptionGroup>

      <OptionGroup legend="Letra">
        {template.fontPairings.map((pairing) => (
          <Option key={pairing.id} name="fonts" value={pairing.id} checked={pairing.id === pairingId} onSelect={() => onChange("fonts", { ...theme, fontPairingId: pairing.id })} label={pairing.name}>
            <span className="flex h-24 flex-col items-center justify-center gap-1.5 px-2 text-ink">
              <span className="line-clamp-1 text-[1.625rem] leading-tight" style={font(pairing.accent ?? pairing.display)}>
                {sampleName}
              </span>
              <span className="text-body-sm text-ink-muted" style={font(pairing.body)}>
                Te esperamos
              </span>
            </span>
          </Option>
        ))}
      </OptionGroup>

      <div className="flex flex-col gap-3">
        <h3 className="text-subtitle font-semibold text-ink">Detalles</h3>
        <Toggle label="Adornos" description="Dibujos en las esquinas y junto a los títulos." checked={theme.ornaments} onChange={(ornaments) => onChange("ornaments", { ...theme, ornaments })} />
        {template.style.heroLayout === "framed" ? (
          <Toggle label="Portada en blanco y negro" checked={theme.monochromeCover} onChange={(monochromeCover) => onChange("monochrome", { ...theme, monochromeCover })} />
        ) : null}
      </div>

      <MoreOptions defaultOpen={Boolean(accent)}>
        <div className="flex flex-col gap-2">
          <label htmlFor="editor-accent" className="font-semibold text-ink">
            Color de los botones
          </label>
          <div className="flex items-center gap-4">
            <input
              id="editor-accent"
              type="color"
              value={accent ?? palette.accent}
              onChange={(event) => onChange("accent", { ...theme, accent: event.target.value.toUpperCase() })}
              className="h-12 w-16 cursor-pointer rounded-md border border-line-strong bg-surface p-1"
            />
            {accent ? (
              <button type="button" onClick={() => onChange("accent-reset", { ...theme, accent: undefined })} className="min-h-11 font-semibold text-primary underline-offset-4 hover:underline">
                Usar el color del diseño
              </button>
            ) : null}
          </div>
          {!accentOk ? (
            <InlineAlert tone="warning" title="Ese color se lee mal en los botones">
              Usaremos el del diseño. Prueba uno con más contraste.
            </InlineAlert>
          ) : null}
        </div>
      </MoreOptions>
    </div>
  );
}

function OptionGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-subtitle font-semibold text-ink">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </fieldset>
  );
}

function Option({
  name,
  value,
  checked,
  onSelect,
  label,
  hint,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="relative flex cursor-pointer flex-col overflow-hidden rounded-lg border-2 border-line bg-surface hover:border-line-strong has-[:checked]:border-primary has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne">
      <input type="radio" name={name} value={value} className="sr-only" checked={checked} onChange={onSelect} />
      <span aria-hidden="true">{children}</span>
      <span className="flex min-h-11 flex-1 items-center justify-between gap-2 px-3 py-2">
        <span className="flex flex-col">
          <span className="text-body-sm font-semibold text-ink">{label}</span>
          {hint ? <span className="text-body-sm text-ink-muted">{hint}</span> : null}
        </span>
        {checked ? (
          <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-white">
            <EditorIcon path={GLYPH.check} size={13} />
          </span>
        ) : null}
      </span>
    </label>
  );
}

function Dots({ colors }: { colors: string[] }) {
  return (
    <span className="flex gap-1.5">
      {colors.map((color, index) => (
        <span key={index} className="size-6 rounded-full border border-ink-subtle/40" style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}
