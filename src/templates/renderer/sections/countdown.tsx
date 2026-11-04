"use client";

import { useSyncExternalStore } from "react";

/**
 * Cuenta regresiva (isla cliente). Usa un "store" de reloj con
 * useSyncExternalStore: en el servidor no hay hora (evita desajustes de
 * hidratación) y en el navegador se actualiza cada segundo.
 * Accesible: no anuncia cada segundo (sin aria-live); la fecha completa
 * está en el texto alternativo.
 */
function subscribe(callback: () => void) {
  const id = setInterval(callback, 1000);
  return () => clearInterval(id);
}
const getSnapshot = () => Math.floor(Date.now() / 1000);
const getServerSnapshot = () => null;

export function CountdownClock({
  startsAt,
  label,
  zeroMessage,
  afterMessage,
}: {
  startsAt: string;
  label: string;
  zeroMessage: string;
  afterMessage: string | null;
}) {
  const nowSeconds = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const target = Math.floor(new Date(startsAt).getTime() / 1000);

  if (nowSeconds === null) {
    return <p className="inv-muted">{label}</p>;
  }

  const diff = target - nowSeconds;
  if (diff <= 0) {
    // El "día del evento" dura 24 h desde la hora de inicio.
    if (diff > -86_400) return <p className="inv-display text-[2rem]">{zeroMessage}</p>;
    return afterMessage ? <p className="inv-display text-[1.75rem]">{afterMessage}</p> : null;
  }

  const units = [
    { value: Math.floor(diff / 86_400), label: "días" },
    { value: Math.floor((diff % 86_400) / 3600), label: "horas" },
    { value: Math.floor((diff % 3600) / 60), label: "min" },
    { value: diff % 60, label: "seg" },
  ];

  return (
    <div role="timer" aria-label={label} className="grid w-full max-w-md grid-cols-4 gap-2 sm:gap-4">
      {units.map((unit) => (
        <div key={unit.label} className="inv-card flex flex-col items-center gap-1 px-1 py-4" aria-hidden="true">
          <span className="inv-display text-[2rem] leading-none tabular-nums sm:text-[2.5rem]">
            {String(unit.value).padStart(2, "0")}
          </span>
          <span className="inv-label text-[0.6875rem]">{unit.label}</span>
        </div>
      ))}
    </div>
  );
}
