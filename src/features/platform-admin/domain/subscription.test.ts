import { describe, expect, it } from "vitest";
import { addDays, defaultSubscriptionEnd, endOfDayInZone, subscriptionStatus } from "./subscription";

describe("vigencia de la suscripción por evento", () => {
  it("por defecto vence 30 días después del evento", () => {
    expect(defaultSubscriptionEnd("2027-06-14T18:00")).toBe("2027-07-14");
    expect(addDays("2027-12-20", 30)).toBe("2028-01-19");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("vence al final del día en la zona del evento", () => {
    expect(endOfDayInZone("2027-07-14", "America/Mexico_City")).toBe("2027-07-14T23:59:59-06:00");
    expect(endOfDayInZone("2027-07-14", "America/Tijuana")).toBe("2027-07-14T23:59:59-07:00");
    expect(endOfDayInZone("2027-01-14", "America/Tijuana")).toBe("2027-01-14T23:59:59-08:00");
    expect(endOfDayInZone("2027-07-14", "UTC")).toBe("2027-07-14T23:59:59+00:00");
    expect(new Date(endOfDayInZone("2027-07-14", "America/Mexico_City")).toISOString()).toBe("2027-07-15T05:59:59.000Z");
  });

  it("estado", () => {
    const now = new Date("2027-07-01T00:00:00Z");
    expect(subscriptionStatus({ isEnabled: false, enabledUntil: null, hasHistory: false }, now)).toBe("none");
    expect(subscriptionStatus({ isEnabled: true, enabledUntil: "2027-07-14T23:59:59-06:00", hasHistory: true }, now)).toBe("active");
    expect(subscriptionStatus({ isEnabled: true, enabledUntil: "2027-06-14T23:59:59-06:00", hasHistory: true }, now)).toBe("expired");
    expect(subscriptionStatus({ isEnabled: false, enabledUntil: "2027-07-14T23:59:59-06:00", hasHistory: true }, now)).toBe("cancelled");
  });
});
