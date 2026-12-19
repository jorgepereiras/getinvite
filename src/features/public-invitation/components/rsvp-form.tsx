"use client";

import { useRef, useState, useTransition } from "react";
import { type ActionResult } from "@/lib/errors/action-result";
import { type GroupGuest } from "../group";
import { type RsvpResult } from "../rsvp-schema";

type Status = "attending" | "declined";
type Companion = { key: string; fullName: string; dietaryNotes: string };

export type RsvpFormProps = {
  action: (input: unknown) => Promise<ActionResult<RsvpResult>>;
  guests: GroupGuest[];
  passes: number;
  groupName: string;
  askMessage: boolean;
  askDietary: boolean;
  closed: boolean;
  respondedAt: string | null;
  initialMessage: string | null;
  deadlineLabel: string | null;
  /** "Agregar a mi calendario" tras confirmar asistencia (UX-04). */
  calendarHref?: string;
  /** Pase de acceso (MP+4): imagen del QR si ya hay alguien confirmado. */
  passQr?: string | null;
};

const newKey = () => crypto.randomUUID();

/**
 * Confirmación del grupo desde su enlace (F-11). Solo muestra a los integrantes
 * del grupo. Si falla la red, conserva lo capturado y reintenta con el mismo id
 * de envío (la base no duplica). Cualquier cambio genera un id nuevo.
 */
export function RsvpForm(props: RsvpFormProps) {
  const named = props.guests.filter((guest) => guest.kind === "named");
  const initialAnswers = Object.fromEntries(
    named.filter((guest) => guest.rsvpStatus !== "pending").map((guest) => [guest.id, guest.rsvpStatus as Status]),
  );
  const [answers, setAnswers] = useState<Record<string, Status>>(initialAnswers);
  const [dietary, setDietary] = useState<Record<string, string>>(
    Object.fromEntries(named.map((guest) => [guest.id, guest.dietaryNotes ?? ""])),
  );
  const [companions, setCompanions] = useState<Companion[]>(
    props.guests
      .filter((guest) => guest.kind === "companion")
      .map((guest) => ({ key: guest.id, fullName: guest.fullName, dietaryNotes: guest.dietaryNotes ?? "" })),
  );
  const [message, setMessage] = useState(props.initialMessage ?? "");
  const [view, setView] = useState<"form" | "done">(props.respondedAt ? "done" : "form");
  const [summary, setSummary] = useState<RsvpResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submissionId = useRef<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const touched = () => {
    submissionId.current = null;
    setError(null);
  };
  const attendingNamed = named.filter((guest) => answers[guest.id] === "attending").length;
  const free = props.passes - attendingNamed - companions.length;
  const single = named.length === 1 && props.passes === 1;

  function submit(override?: { answers: Record<string, Status>; companions: Companion[] }) {
    const currentAnswers = override?.answers ?? answers;
    const currentCompanions = override?.companions ?? companions;
    if (named.some((guest) => !currentAnswers[guest.id])) {
      setError(single ? "Indica si asistirás." : "Indica si cada persona asistirá.");
      return;
    }
    if (currentCompanions.some((companion) => companion.fullName.trim().length < 2)) {
      setError("Escribe el nombre de cada acompañante.");
      return;
    }
    submissionId.current ??= crypto.randomUUID();
    const input = {
      submissionId: submissionId.current,
      website: honeypot.current?.value ?? "",
      responses: named.map((guest) => ({
        guestId: guest.id,
        status: currentAnswers[guest.id],
        dietaryNotes: props.askDietary && currentAnswers[guest.id] === "attending" ? dietary[guest.id] : "",
      })),
      companions: currentCompanions.map((companion) => ({
        fullName: companion.fullName,
        dietaryNotes: props.askDietary ? companion.dietaryNotes : "",
      })),
      message: props.askMessage ? message : "",
    };
    startTransition(async () => {
      try {
        const result = await props.action(input);
        if (result.ok) {
          submissionId.current = null;
          setSummary(result.data);
          setView("done");
          setError(null);
        } else {
          setError(result.error.message);
        }
      } catch {
        setError("No pudimos enviar tu respuesta. Revisa tu conexión e inténtalo de nuevo; tus datos se conservan.");
      }
    });
  }

  if (view === "done") {
    const attending = summary?.attending ?? props.guests.filter((guest) => guest.rsvpStatus === "attending").length;
    const passQr = attending > 0 ? (summary ? summary.passQr : props.passQr) : null;
    return (
      <div className="inv-card flex w-full max-w-md flex-col items-center gap-3" role="status" data-testid="rsvp-done">
        <p className="inv-display text-[1.5rem]">{attending > 0 ? "¡Gracias por confirmar!" : "Gracias por avisarnos"}</p>
        <p>
          {attending > 0
            ? `Confirmaste ${attending} de ${props.passes} ${props.passes === 1 ? "lugar" : "lugares"}.`
            : "Lamentamos que no puedan acompañarnos."}
        </p>
        {passQr ? <AccessPass qr={passQr} groupName={props.groupName} people={attending} /> : null}
        {attending > 0 && props.calendarHref ? (
          <a href={props.calendarHref} download className="inv-button">
            Agregar a mi calendario
          </a>
        ) : null}
        {props.closed ? (
          <p className="inv-muted text-[0.9375rem]">El periodo de confirmación terminó. Si necesitas un cambio, contacta a los anfitriones.</p>
        ) : (
          <button type="button" className="inv-button inv-button-outline" onClick={() => setView("form")}>
            Modificar respuesta
          </button>
        )}
      </div>
    );
  }

  if (props.closed) {
    return (
      <div className="inv-card flex w-full max-w-md flex-col items-center gap-3" role="status">
        <p>
          El periodo de confirmación terminó{props.deadlineLabel ? ` el ${props.deadlineLabel}` : ""}. Si necesitas un cambio, contacta a los anfitriones.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="inv-card flex w-full max-w-md flex-col gap-5 text-left"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      aria-label={`Confirmación de ${props.groupName}`}
    >
      {props.deadlineLabel ? (
        <p className="text-center">
          Confirma antes del <strong className="first-letter:uppercase">{props.deadlineLabel}</strong>
        </p>
      ) : null}

      {/* Campo trampa: invisible para personas, los bots lo llenan. */}
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      <fieldset className="flex flex-col gap-4">
        <legend className="inv-label mb-2">{single ? "¿Asistirás?" : `Lugares para tu grupo: ${props.passes}`}</legend>
        {named.map((guest) => (
          <div key={guest.id} className="flex flex-col gap-2">
            {single ? null : <span className="font-semibold">{guest.fullName}</span>}
            <div className="flex gap-2" role="group" aria-label={`Asistencia de ${guest.fullName}`}>
              {(["attending", "declined"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="inv-choice"
                  aria-pressed={answers[guest.id] === value}
                  disabled={value === "attending" && answers[guest.id] !== "attending" && free <= 0}
                  onClick={() => {
                    touched();
                    setAnswers((current) => ({ ...current, [guest.id]: value }));
                  }}
                >
                  {value === "attending" ? (single ? "Sí, asistiré" : "Asistirá") : single ? "No podré" : "No asistirá"}
                </button>
              ))}
            </div>
            {props.askDietary && answers[guest.id] === "attending" ? (
              <label className="flex flex-col gap-1 text-[0.9375rem]">
                <span className="inv-muted">Restricciones alimentarias (opcional)</span>
                <input
                  className="inv-input"
                  maxLength={200}
                  value={dietary[guest.id] ?? ""}
                  onChange={(event) => {
                    touched();
                    setDietary((current) => ({ ...current, [guest.id]: event.target.value }));
                  }}
                />
              </label>
            ) : null}
          </div>
        ))}
      </fieldset>

      {companions.length > 0 || free > 0 ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="inv-label mb-2">Acompañantes</legend>
          {companions.map((companion, index) => (
            <div key={companion.key} className="flex flex-col gap-2">
              <div className="flex gap-2">
                <label className="flex flex-1 flex-col gap-1">
                  <span className="sr-only">Nombre del acompañante {index + 1}</span>
                  <input
                    className="inv-input"
                    placeholder="Nombre y apellido"
                    maxLength={100}
                    value={companion.fullName}
                    onChange={(event) => {
                      touched();
                      setCompanions((current) => current.map((item) => (item.key === companion.key ? { ...item, fullName: event.target.value } : item)));
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="inv-choice flex-none px-4"
                  aria-label={`Quitar acompañante ${index + 1}`}
                  onClick={() => {
                    touched();
                    setCompanions((current) => current.filter((item) => item.key !== companion.key));
                  }}
                >
                  ✕
                </button>
              </div>
              {props.askDietary ? (
                <input
                  className="inv-input"
                  placeholder="Restricciones alimentarias (opcional)"
                  aria-label={`Restricciones alimentarias del acompañante ${index + 1}`}
                  maxLength={200}
                  value={companion.dietaryNotes}
                  onChange={(event) => {
                    touched();
                    setCompanions((current) => current.map((item) => (item.key === companion.key ? { ...item, dietaryNotes: event.target.value } : item)));
                  }}
                />
              ) : null}
            </div>
          ))}
          {free > 0 ? (
            <button
              type="button"
              className="inv-button inv-button-outline self-start"
              onClick={() => {
                touched();
                setCompanions((current) => [...current, { key: newKey(), fullName: "", dietaryNotes: "" }]);
              }}
            >
              + Agregar acompañante ({free} {free === 1 ? "lugar" : "lugares"})
            </button>
          ) : null}
        </fieldset>
      ) : null}

      {props.askMessage ? (
        <label className="flex flex-col gap-1">
          <span className="inv-label">Mensaje para los anfitriones (opcional)</span>
          <textarea
            className="inv-input"
            rows={3}
            maxLength={500}
            value={message}
            onChange={(event) => {
              touched();
              setMessage(event.target.value);
            }}
          />
        </label>
      ) : null}

      {error ? (
        <p className="inv-notice" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className="inv-button" disabled={pending}>
        {pending ? "Enviando…" : "Enviar confirmación"}
      </button>
      {!single ? (
        <button
          type="button"
          className="inv-muted text-[0.9375rem] underline underline-offset-4"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("¿Confirmas que nadie de tu grupo podrá asistir?")) return;
            const allDeclined = Object.fromEntries(named.map((guest) => [guest.id, "declined" as Status]));
            touched();
            setAnswers(allDeclined);
            setCompanions([]);
            submit({ answers: allDeclined, companions: [] });
          }}
        >
          Nadie de nuestro grupo podrá asistir
        </button>
      ) : null}
    </form>
  );
}

/** Pase de acceso: el QR que se muestra en la entrada del evento (MP+4). */
function AccessPass({ qr, groupName, people }: { qr: string; groupName: string; people: number }) {
  return (
    <div className="my-2 flex w-full flex-col items-center gap-2 border-y border-(--inv-line) py-5" data-testid="access-pass">
      <p className="inv-label">Tu pase de acceso</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR incrustado (data:), sin URL que optimizar */}
      <img src={qr} alt={`Código QR del pase de ${groupName}`} width={224} height={224} className="size-56 rounded-md bg-white" />
      <p className="font-semibold">
        {groupName} · {people} {people === 1 ? "persona" : "personas"}
      </p>
      <p className="inv-muted text-[0.9375rem] text-balance">Muéstralo en la entrada. Guárdalo por si ese día no tienes señal.</p>
      <a href={qr} download="pase-de-acceso.png" className="inv-button inv-button-outline">
        Guardar pase
      </a>
    </div>
  );
}
