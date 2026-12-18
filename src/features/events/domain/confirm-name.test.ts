import { describe, expect, it } from "vitest";
import { confirmsEventName } from "./confirm-name";

describe("confirmsEventName", () => {
  it("acepta el nombre aunque cambien mayúsculas o espacios", () => {
    expect(confirmsEventName("Boda de Ana y Luis", "Boda de Ana y Luis")).toBe(true);
    expect(confirmsEventName("  boda de  ana y luis ", "Boda de Ana y Luis")).toBe(true);
    expect(confirmsEventName("XV de Sofi\u0301a", "XV de Sof\u00eda")).toBe(true);
  });
  it("rechaza vacío, parcial o distinto", () => {
    expect(confirmsEventName("", "Boda")).toBe(false);
    expect(confirmsEventName(" ", " ")).toBe(false);
    expect(confirmsEventName("Boda de Ana", "Boda de Ana y Luis")).toBe(false);
    expect(confirmsEventName("XV de Sofia", "XV de Sofía")).toBe(false);
  });
});
