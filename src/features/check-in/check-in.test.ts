import jsQR from "jsqr";
import { PNG } from "pngjs";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { doorStatus, overConfirmed } from "./domain/door";
import { parseScannedCode, passCode } from "./domain/pass";

const TOKEN = "AbCdEfGhIjKlMnOpQrSt-_12";
const entry = (people: number) => ({ id: crypto.randomUUID(), people, at: "2027-06-14T18:00:00Z" });
const group = (passes: number, attending: number, entries: number[] = [], responded = true) => ({ passes, attending, responded, entries: entries.map(entry) });

describe("código del pase", () => {
  it("ida y vuelta, leyendo el QR como la cámara", async () => {
    const png = PNG.sync.read(await QRCode.toBuffer(passCode(TOKEN), { type: "png", width: 512 }));
    const text = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)!.data;
    expect(parseScannedCode(text)).toEqual({ kind: "pass", token: TOKEN });
  });
  it("no es una dirección: leerlo no abre nada", () => {
    expect(passCode(TOKEN)).not.toMatch(/^https?:/);
  });
  it("distingue el QR de la invitación y rechaza lo demás", () => {
    expect(parseScannedCode(`https://getinvite.mx/i/${TOKEN}`)).toEqual({ kind: "invitation" });
    expect(parseScannedCode("https://getinvite.mx/e/ana-y-luis")).toEqual({ kind: "invitation" });
    for (const text of ["", TOKEN, `getinvite-pase:${TOKEN}x`, "getinvite-pase:corto", "https://otro.mx/promo"]) {
      expect(parseScannedCode(text)).toEqual({ kind: "unknown" });
    }
  });
});

describe("estado en la puerta", () => {
  it("propone a todos los confirmados que faltan", () => {
    expect(doorStatus(group(4, 3))).toMatchObject({ entered: 0, available: 4, expected: 3, suggested: 3, notice: { tone: "success" } });
    expect(doorStatus(group(4, 3, [1]))).toMatchObject({ entered: 1, available: 3, expected: 2, suggested: 2, notice: { text: "Ya entraron 1. Faltan 2 personas." } });
  });
  it("avisa sin bloquear mientras queden pases", () => {
    expect(doorStatus(group(4, 2, [2]))).toMatchObject({ available: 2, suggested: 1, notice: { tone: "warning" } });
    expect(doorStatus(group(2, 0, [], false)).notice).toEqual({ tone: "warning", text: "No confirmó su asistencia." });
    expect(doorStatus(group(2, 0)).notice).toEqual({ tone: "warning", text: "Dijo que no asistiría." });
  });
  it("pase completo: nada por registrar", () => {
    expect(doorStatus(group(2, 2, [1, 1]))).toMatchObject({ available: 0, suggested: 0, notice: { tone: "danger" } });
    // Si después le bajan los pases, nunca queda en negativo.
    expect(doorStatus(group(1, 1, [2]))).toMatchObject({ available: 0, expected: 0 });
  });
  it("avisa cuando entran más de los confirmados", () => {
    const status = doorStatus(group(4, 2));
    expect(overConfirmed(status, 2, 2)).toBeNull();
    expect(overConfirmed(status, 3, 2)).toBe("1 persona más de las que confirmaron.");
    expect(overConfirmed(doorStatus(group(4, 0)), 2, 0)).toBeNull(); // Ya lo dice el aviso principal.
  });
});
