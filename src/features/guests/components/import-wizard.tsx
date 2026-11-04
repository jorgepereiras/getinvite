"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Spinner } from "@/components/ui/spinner";
import { type FormState } from "@/lib/errors/action-result";
import { type ImportPreview } from "../domain/csv";
import { CSV_TEMPLATE } from "../domain/csv-template";
import { plural } from "../domain/labels";

type PreviewAction = (prev: FormState<ImportPreview>, formData: FormData) => Promise<FormState<ImportPreview>>;
type CommitAction = (prev: FormState<{ groups: number; guests: number }>, formData: FormData) => Promise<FormState<{ groups: number; guests: number }>>;

const TEMPLATE_HREF = `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${CSV_TEMPLATE}`)}`;

/**
 * P-13 Importar CSV (RN-40): preparar → subir → revisar → listo. El servidor
 * valida en la vista previa y de nuevo al importar (todo o nada).
 */
export function ImportWizard({
  eventId,
  guestsHref,
  preview,
  commit,
}: {
  eventId: string;
  guestsHref: string;
  preview: PreviewAction;
  commit: CommitAction;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [review, setReview] = useState<FormState<ImportPreview>>(null);
  const [result, setResult] = useState<FormState<{ groups: number; guests: number }>>(null);
  const [checking, startChecking] = useTransition();
  const [importing, startImporting] = useTransition();

  const formData = (selected: File) => {
    const data = new FormData();
    data.set("eventId", eventId);
    data.set("file", selected);
    return data;
  };

  function choose(selected: File | null) {
    setFile(selected);
    setResult(null);
    setReview(null);
    if (selected) startChecking(async () => setReview(await preview(null, formData(selected))));
  }

  if (result?.ok) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-line bg-surface px-6 py-10 text-center">
        <p className="text-4xl" aria-hidden="true">🎉</p>
        <h2 className="font-display text-display-md font-medium text-ink">¡Listo!</h2>
        <p className="text-ink-muted">{result.message}</p>
        <Link href={guestsHref} className="inline-flex h-11 items-center rounded-md bg-primary px-5 font-semibold text-white">
          Ver invitados
        </Link>
      </div>
    );
  }

  const data = review?.ok ? review.data : null;
  const canImport = Boolean(file && data && data.errors.length === 0 && data.groups.length > 0);

  return (
    <ol className="flex flex-col gap-6">
      <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
        <h2 className="text-subtitle font-semibold text-ink">1. Prepara tu archivo</h2>
        <p className="text-body-sm text-ink-muted">
          Una fila por invitado. Las filas con el mismo <strong>grupo</strong> se juntan en un solo grupo; para un grupo sin
          nombres de invitados, deja vacía la columna <strong>invitado</strong>. Columnas: grupo y pases (obligatorias), invitado,
          nino, principal, telefono y etiqueta. Hasta 1000 filas y 1 MB.
        </p>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-caption">
            <thead className="text-ink-muted">
              <tr>
                {["grupo", "pases", "invitado", "nino", "principal", "telefono", "etiqueta"].map((column) => (
                  <th key={column} className="px-2 py-1 font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CSV_TEMPLATE.split("\r\n")
                .slice(1, 4)
                .map((line) => (
                  <tr key={line} className="border-t border-line">
                    {line.split(",").map((value, index) => (
                      <td key={index} className="px-2 py-1 whitespace-nowrap">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href={TEMPLATE_HREF} download="plantilla-invitados.csv" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-body-sm font-semibold text-ink hover:bg-paper">
            Descargar plantilla
          </a>
          <span className="text-caption text-ink-muted">Si usas Excel: Guardar como → “CSV UTF-8 (delimitado por comas)”.</span>
        </div>
      </li>

      <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
        <h2 className="text-subtitle font-semibold text-ink">2. Sube el archivo</h2>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed border-line-strong bg-paper p-6 text-center has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne">
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={checking || importing}
            onChange={(event) => {
              choose(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
          <span className="font-semibold text-primary">{file ? "Elegir otro archivo" : "Elegir archivo CSV"}</span>
          <span className="text-caption text-ink-muted">{file ? file.name : "Máximo 1 MB"}</span>
        </label>
      </li>

      <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5" aria-live="polite">
        <h2 className="text-subtitle font-semibold text-ink">3. Revisa e importa</h2>
        {checking ? (
          <p className="flex items-center gap-2 text-ink-muted">
            <Spinner /> Revisando tu archivo…
          </p>
        ) : null}
        {!checking && !review ? <p className="text-body-sm text-ink-muted">Sube un archivo para ver la vista previa.</p> : null}
        {review && !review.ok ? <InlineAlert tone="danger" title={review.error.message} /> : null}
        {data ? <PreviewSummary preview={data} /> : null}
        {result && !result.ok ? <InlineAlert tone="danger" title={result.error.message} /> : null}
        {canImport ? (
          <Button
            className="self-start"
            loading={importing}
            onClick={() => file && startImporting(async () => setResult(await commit(null, formData(file))))}
          >
            Importar {plural(data!.totals.groups, "grupo", "grupos")}
          </Button>
        ) : null}
      </li>
    </ol>
  );
}

function PreviewSummary({ preview }: { preview: ImportPreview }) {
  if (preview.errors.length) {
    return (
      <div className="flex flex-col gap-2">
        <InlineAlert tone="danger" title={`El archivo tiene ${plural(preview.errors.length, "error", "errores")}. No se importará nada hasta corregirlos.`} />
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto text-body-sm" data-testid="import-errors">
          {preview.errors.map((error, index) => (
            <li key={index} className="text-danger">
              {error.row ? <strong>Fila {error.row}: </strong> : null}
              {error.message}
            </li>
          ))}
        </ul>
        <p className="text-body-sm text-ink-muted">Corrige el archivo y súbelo de nuevo.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <InlineAlert
        tone="success"
        title={`Se crearán ${plural(preview.totals.groups, "grupo", "grupos")} y ${plural(preview.totals.guests, "invitado", "invitados")} (${plural(preview.totals.passes, "pase", "pases")}).`}
      />
      {preview.warnings.length ? (
        <details className="rounded-md bg-warning-soft p-3 text-body-sm text-ink">
          <summary className="cursor-pointer font-semibold">{plural(preview.warnings.length, "aviso", "avisos")} (no impiden importar)</summary>
          <ul className="mt-2 list-disc pl-5">
            {preview.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto rounded-md border border-line text-body-sm">
        {preview.groups.map((group) => (
          <li key={`${group.row}-${group.name}`} className="flex flex-col gap-0.5 px-3 py-2">
            <span className="font-semibold text-ink">
              {group.name} · {plural(group.passes, "pase", "pases")}
              {group.label ? ` · ${group.label}` : ""}
            </span>
            <span className="text-ink-muted">
              {group.guests.length ? group.guests.map((guest) => `${guest.isPrimary ? "★ " : ""}${guest.fullName}${guest.isChild ? " (niño/a)" : ""}`).join(", ") : "Sin invitados con nombre"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
