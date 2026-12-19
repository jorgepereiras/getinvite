/** Reglas de la puerta (MP+4, ADR-039). Código puro; la base repite el límite de pases. */

export type DoorEntry = { id: string; people: number; at: string };
export type DoorGroup = {
  id: string;
  name: string;
  label: string | null;
  passes: number;
  /** Personas confirmadas. */
  attending: number;
  responded: boolean;
  people: { name: string; isChild: boolean }[];
  /** Todos los nombres del grupo, confirmados o no (búsqueda). */
  names: string[];
  entries: DoorEntry[];
};

export type DoorStatus = {
  entered: number;
  /** Lugares que quedan según los pases: límite de lo que se puede registrar. */
  available: number;
  /** Confirmados que aún no entran. */
  expected: number;
  /** Cantidad propuesta al abrir el grupo. */
  suggested: number;
  notice: { tone: "success" | "warning" | "danger"; text: string };
};

const people = (count: number) => `${count} ${count === 1 ? "persona" : "personas"}`;

export function doorStatus(group: Pick<DoorGroup, "passes" | "attending" | "responded" | "entries">): DoorStatus {
  const entered = group.entries.reduce((sum, entry) => sum + entry.people, 0);
  const available = Math.max(0, group.passes - entered);
  const expected = Math.max(0, group.attending - entered);
  const suggested = available === 0 ? 0 : Math.min(available, Math.max(1, expected));

  let notice: DoorStatus["notice"];
  if (available === 0) notice = { tone: "danger", text: "Ya entraron todas las personas de este pase." };
  else if (group.attending === 0) notice = { tone: "warning", text: group.responded ? "Dijo que no asistiría." : "No confirmó su asistencia." };
  else if (expected === 0) notice = { tone: "warning", text: `Ya entraron todos los confirmados. Le quedan pases para ${people(available)} más.` };
  else if (entered > 0) notice = { tone: "success", text: `Ya entraron ${entered}. Falta${expected === 1 ? "" : "n"} ${people(expected)}.` };
  else notice = { tone: "success", text: `${people(group.attending)} ${group.attending === 1 ? "confirmada" : "confirmadas"}.` };
  return { entered, available, expected, suggested, notice };
}

/** Aviso al registrar a más personas de las confirmadas (permitido hasta los pases). */
export function overConfirmed(status: Pick<DoorStatus, "expected">, count: number, attending: number): string | null {
  const extra = count - status.expected;
  if (attending === 0 || extra <= 0) return null;
  return `${people(extra)} más de las que confirmaron.`;
}
