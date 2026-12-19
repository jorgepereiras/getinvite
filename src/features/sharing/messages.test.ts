import { describe, expect, it } from "vitest";
import { type MessageGroup, splitGroups, turnOf } from "./domain/messages";
import { DEFAULT_MESSAGES, MESSAGE_KINDS, renderTemplate, validateTemplate } from "./domain/whatsapp";

const now = new Date("2027-03-10T18:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
const group = (patch: Partial<MessageGroup> = {}): MessageGroup => ({
  sentAt: ago(10), remindedAt: null, changeNotifiedAt: null, rsvpState: "no_response", attendingTotal: 0, ...patch,
});
const context = { now, changeNoticeAt: ago(1) };

describe("a quién le toca cada mensaje", () => {
  it("invitación: solo a quien no se le ha enviado", () => {
    expect(turnOf("invitation", group({ sentAt: null }), context)).toBe("todo");
    expect(turnOf("invitation", group(), context)).toBe("done");
  });

  it("recordatorio: enviados sin respuesta o con respuesta parcial", () => {
    expect(turnOf("reminder", group(), context)).toBe("todo");
    expect(turnOf("reminder", group({ rsvpState: "partial", attendingTotal: 1 }), context)).toBe("todo");
    expect(turnOf("reminder", group({ rsvpState: "responded", attendingTotal: 2 }), context)).toBeNull();
    expect(turnOf("reminder", group({ sentAt: null }), context)).toBeNull();
  });

  it("recordatorio: descansa 3 días y después vuelve a la lista", () => {
    expect(turnOf("reminder", group({ remindedAt: ago(2.9) }), context)).toBe("done");
    expect(turnOf("reminder", group({ remindedAt: ago(3) }), context)).toBe("todo");
  });

  it("recordatorio: primero quien lleva más tiempo sin uno", () => {
    const a = group({ remindedAt: ago(4) });
    const b = group({ sentAt: ago(8) });
    const c = group({ sentAt: ago(20), remindedAt: ago(6) });
    expect(splitGroups("reminder", [a, b, c], context).todo).toEqual([b, c, a]);
  });

  it("aviso: enviados, salvo quienes no asistirán; un aviso nuevo reinicia la cuenta", () => {
    expect(turnOf("change", group(), context)).toBe("todo");
    expect(turnOf("change", group({ rsvpState: "responded", attendingTotal: 2 }), context)).toBe("todo");
    expect(turnOf("change", group({ rsvpState: "responded", attendingTotal: 0 }), context)).toBeNull();
    expect(turnOf("change", group({ sentAt: null }), context)).toBeNull();
    expect(turnOf("change", group({ changeNotifiedAt: ago(0.5) }), context)).toBe("done");
    expect(turnOf("change", group({ changeNotifiedAt: ago(2) }), context)).toBe("todo");
    expect(turnOf("change", group(), { now, changeNoticeAt: null })).toBeNull();
  });
});

describe("textos por tipo de mensaje", () => {
  it("los predeterminados son válidos", () => {
    for (const kind of MESSAGE_KINDS) for (const text of Object.values(DEFAULT_MESSAGES[kind])) expect(validateTemplate(text, kind)).toEqual([]);
  });

  it("{cambio} es obligatorio en el aviso y no existe en los demás", () => {
    expect(validateTemplate("Hola {enlace}", "change")).toContain("El mensaje debe incluir {cambio}.");
    expect(validateTemplate("{cambio} {enlace}", "reminder").join(" ")).toMatch(/no válidas: \{cambio\}/);
  });

  it("el texto del cambio no se interpreta como variable", () => {
    const values = { grupo: "Ana", pases: "1", enlace: "https://x.mx/i/a", evento: "Boda", fecha_limite: "hoy" };
    expect(renderTemplate("{cambio} · {enlace}", { ...values, cambio: "usa {enlace}" })).toBe("usa {enlace} · https://x.mx/i/a");
    expect(renderTemplate("{constructor} {cambio}", values)).toBe("{constructor} {cambio}");
  });
});
