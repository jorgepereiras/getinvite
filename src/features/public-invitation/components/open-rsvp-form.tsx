"use client";

import { useRef, useState, useTransition } from "react";
import { type ActionResult } from "@/lib/errors/action-result";

export type OpenRsvpFormProps = {
  action: (input: unknown) => Promise<ActionResult>;
  maxAttendees: number;
  askMessage: boolean;
};

/**
 * Confirmación abierta desde el enlace general (F-13). La respuesta queda "por
 * revisar": no se muestra como confirmada. Si falla la red se conservan los
 * datos y se reintenta con el mismo id de envío (la base no duplica).
 */
export function OpenRsvpForm({ action, maxAttendees, askMessage }: OpenRsvpFormProps) {
  const [fullName, setFullName] = useState("");
  const [attending, setAttending] = useState<boolean | null>(null);
  const [attendees, setAttendees] = useState(1);
  const [companions, setCompanions] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const submissionId = useRef<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const touched = () => {
    submissionId.current = null;
    setError(null);
  };
  const changeAttendees = (count: number) => {
    touched();
    setAttendees(count);
    setCompanions((current) => Array.from({ length: count - 1 }, (_, index) => current[index] ?? ""));
  };

  function submit() {
    if (fullName.trim().length < 2) return setError("Escribe tu nombre y apellido.");
    if (attending === null) return setError("Indica si asistirás.");
    if (attending && companions.some((name) => name.trim().length < 2)) return setError("Escribe el nombre de cada acompañante.");
    submissionId.current ??= crypto.randomUUID();
    const input = {
      submissionId: submissionId.current,
      website: honeypot.current?.value ?? "",
      fullName,
      attending,
      attendees: attending ? attendees : 1,
      companions: attending ? companions : [],
      phone,
      message: askMessage ? message : "",
    };
    startTransition(async () => {
      try {
        const result = await action(input);
        if (result.ok) {
          submissionId.current = null;
          setDone(true);
        } else {
          setError(result.error.message);
        }
      } catch {
        setError("No pudimos enviar tu respuesta. Revisa tu conexión e inténtalo de nuevo; tus datos se conservan.");
      }
    });
  }

  if (done) {
    return (
      <div className="inv-card flex w-full max-w-md flex-col items-center gap-3" role="status" data-testid="open-rsvp-done">
        <p className="inv-display text-[1.5rem]">¡Gracias{fullName.trim() ? `, ${fullName.trim().split(" ")[0]}` : ""}!</p>
        <p>Recibimos tu respuesta; los anfitriones la revisarán.</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="inv-card flex w-full max-w-md flex-col gap-5 text-left"
      aria-label="Confirmar asistencia"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {/* Campo trampa: invisible para personas, los bots lo llenan. */}
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      <label className="flex flex-col gap-1">
        <span className="inv-label">Tu nombre y apellido</span>
        <input
          className="inv-input"
          autoComplete="name"
          maxLength={100}
          value={fullName}
          onChange={(event) => {
            touched();
            setFullName(event.target.value);
          }}
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="inv-label" id="open-rsvp-attending">
          ¿Asistirás?
        </span>
        <div className="flex gap-2" role="group" aria-labelledby="open-rsvp-attending">
          {([true, false] as const).map((value) => (
            <button
              key={String(value)}
              type="button"
              className="inv-choice"
              aria-pressed={attending === value}
              onClick={() => {
                touched();
                setAttending(value);
              }}
            >
              {value ? "Sí, asistiré" : "No podré"}
            </button>
          ))}
        </div>
      </div>

      {attending && maxAttendees > 1 ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">Asistentes</legend>
          <label className="flex flex-col gap-1">
            <span className="inv-label">¿Cuántas personas asistirán, contándote?</span>
            <select className="inv-input" value={attendees} onChange={(event) => changeAttendees(Number(event.target.value))}>
              {Array.from({ length: maxAttendees }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          {companions.map((name, index) => (
            <label key={index} className="flex flex-col gap-1">
              <span className="inv-muted text-[0.9375rem]">Nombre del acompañante {index + 1}</span>
              <input
                className="inv-input"
                placeholder="Nombre y apellido"
                maxLength={100}
                value={name}
                onChange={(event) => {
                  touched();
                  setCompanions((current) => current.map((item, position) => (position === index ? event.target.value : item)));
                }}
              />
            </label>
          ))}
        </fieldset>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="inv-label">Teléfono (opcional)</span>
        <input
          className="inv-input"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          maxLength={30}
          value={phone}
          onChange={(event) => {
            touched();
            setPhone(event.target.value);
          }}
        />
        <span className="inv-muted text-[0.875rem]">Solo lo verán los anfitriones, por si necesitan contactarte.</span>
      </label>

      {askMessage ? (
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
        {pending ? "Enviando…" : "Enviar respuesta"}
      </button>
      <p className="inv-muted text-center text-[0.875rem]">Los anfitriones revisarán tu respuesta. Si recibiste un enlace personal, úsalo para confirmar.</p>
    </form>
  );
}
