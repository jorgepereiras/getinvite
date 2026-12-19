"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type SectionType } from "@/templates/schema/sections";
import { bySortOrder, type DraftSection, isFixedSection } from "../domain/draft";
import { SECTION_HELP, sectionLabel, type SectionSummary } from "../domain/section-guide";
import { EditorIcon, GLYPH, SECTION_GLYPH } from "./editor-icons";
import { PanelHeading } from "./fields";

/** Contenido: las partes que están en la invitación, en orden, y las que se pueden agregar. */
export function ContentPanel({
  eventType,
  sections,
  summaries,
  errors,
  onOpen,
  onMove,
  onAdd,
}: {
  eventType: "wedding" | "xv";
  sections: DraftSection[];
  summaries: Map<string, SectionSummary>;
  errors: Record<string, string>;
  onOpen: (type: SectionType) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onAdd: (section: DraftSection) => void;
}) {
  const [ordering, setOrdering] = useState(false);
  const ordered = bySortOrder(sections);
  const visible = ordered.filter((section) => section.isVisible || isFixedSection(section.type));
  const hidden = ordered.filter((section) => !visible.includes(section));
  const movable = visible.filter((section) => !isFixedSection(section.type));

  return (
    <div className="flex flex-col gap-6">
      <PanelHeading title="Contenido" description="Los textos y las fotos de tu invitación." />

      <section aria-labelledby="partes-visibles" className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <h3 id="partes-visibles" className="text-subtitle font-semibold text-ink">
            En tu invitación
          </h3>
          <button type="button" aria-pressed={ordering} onClick={() => setOrdering(!ordering)} className="min-h-11 font-semibold text-primary underline decoration-line-strong underline-offset-4">
            {ordering ? "Terminar" : "Cambiar orden"}
          </button>
        </div>
        <ol className="overflow-hidden rounded-lg border border-line bg-surface">
          {visible.map((section) => {
            const label = sectionLabel(section.type, eventType);
            const index = movable.indexOf(section);
            const summary = summaries.get(section.id);
            const incomplete = Boolean(errors[section.id]);
            return (
              <li key={section.id} className="flex items-center gap-2 border-t border-line pr-3 first:border-t-0">
                <SectionButton type={section.type} onClick={() => onOpen(section.type)}>
                  <span className="block font-semibold text-ink">{label}</span>
                  <span className={`block truncate text-body-sm ${incomplete || summary?.missing ? "text-warning" : "text-ink-muted"}`}>
                    {incomplete ? "Falta completar un dato" : summary?.text}
                  </span>
                </SectionButton>
                {ordering ? (
                  index >= 0 ? (
                    <>
                      <OrderButton label={`Subir ${label}`} path={GLYPH.up} disabled={index === 0} onClick={() => onMove(section.id, -1)} />
                      <OrderButton label={`Bajar ${label}`} path={GLYPH.down} disabled={index === movable.length - 1} onClick={() => onMove(section.id, 1)} />
                    </>
                  ) : null
                ) : (
                  <EditorIcon path={GLYPH.next} size={18} className="text-ink-muted" />
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {hidden.length > 0 ? (
        <section aria-labelledby="partes-ocultas" className="flex flex-col gap-2.5">
          <h3 id="partes-ocultas" className="text-subtitle font-semibold text-ink">
            También puedes agregar
          </h3>
          <ul className="overflow-hidden rounded-lg border border-line bg-surface">
            {hidden.map((section) => (
              <li key={section.id} className="flex items-center gap-2 border-t border-line pr-3 first:border-t-0">
                <SectionButton type={section.type} onClick={() => onOpen(section.type)}>
                  <span className="block font-semibold text-ink">{sectionLabel(section.type, eventType)}</span>
                  <span className="block text-body-sm text-ink-muted">{SECTION_HELP[section.type]}</span>
                </SectionButton>
                <Button variant="secondary" aria-label={`Agregar ${sectionLabel(section.type, eventType)}`} onClick={() => onAdd(section)}>
                  Agregar
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function SectionButton({ type, onClick, children }: { type: SectionType; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 rounded-md py-2.5 pr-1 pl-3.5 text-left -outline-offset-2 hover:bg-paper">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-paper text-primary">
        <EditorIcon path={SECTION_GLYPH[type]} />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

function OrderButton({ label, path, disabled, onClick }: { label: string; path: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // aria-disabled: conserva el foco al llegar al extremo de la lista.
      aria-disabled={disabled}
      onClick={() => (disabled ? undefined : onClick())}
      className="grid size-11 shrink-0 place-items-center rounded-md border border-line-strong bg-surface text-ink hover:bg-primary-soft aria-disabled:cursor-not-allowed aria-disabled:opacity-35"
    >
      <EditorIcon path={path} size={20} />
    </button>
  );
}
