import { describe, expect, it } from "vitest";
import { totp } from "./totp";

describe("TOTP de pruebas (RFC 6238)", () => {
  it("coincide con los vectores oficiales (SHA-1)", () => {
    // Secreto ASCII "12345678901234567890" en base32
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totp(secret, 59_000, 8)).toBe("94287082");
    expect(totp(secret, 1_111_111_109_000, 8)).toBe("07081804");
    expect(totp(secret, 59_000)).toBe("287082");
  });
});
