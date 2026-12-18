import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

/** La CSP está activa y no bloquea nada legítimo en las pantallas principales. */
function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

async function expectNoViolations(page: Page, url: string, frameAncestors = "'none'") {
  const violations: string[] = [];
  await page.exposeFunction("reportCsp", (detail: string) => violations.push(detail));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { reportCsp: (detail: string) => void }).reportCsp(
        `${event.effectiveDirective} ${event.blockedURI}`,
      );
    });
  });
  const response = await page.goto(url);
  const csp = response?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain(`frame-ancestors ${frameAncestors}`);
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForLoadState("load");
  expect(violations).toEqual([]);
}

test.describe("CSP en páginas públicas", () => {
  for (const url of ["/", "/plantillas", "/plantillas/romantic", "/login"]) {
    test(url, async ({ page }) => expectNoViolations(page, url));
  }
  test("invitación general y personal", async ({ page, context }) => {
    const { publishedSlug, rsvpGroups } = e2eUsers();
    await expectNoViolations(page, `/e/${publishedSlug}`);
    await expectNoViolations(await context.newPage(), `/i/${rsvpGroups.ajena!.token}`);
  });
  test("bloquea scripts y conexiones a otros dominios", async ({ page }) => {
    await page.goto("/login");
    const blocked = await page.evaluate(async () => {
      const script = await new Promise<string>((resolve) => {
        const element = document.createElement("script");
        element.src = "https://evil.example/x.js";
        document.addEventListener("securitypolicyviolation", (event) => resolve(event.effectiveDirective), { once: true });
        document.head.append(element);
      });
      const connect = await new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) => resolve(event.effectiveDirective), { once: true });
        fetch("https://evil.example/robo").catch(() => undefined);
      });
      return { script, connect };
    });
    expect(blocked).toEqual({ script: "script-src-elem", connect: "connect-src" });
  });
});

test.describe("CSP en el panel", () => {
  test.use({ storageState: PLANNER_STATE });
  test("resumen, editor y vista previa", async ({ page, context }) => {
    const { planner, editorEventId } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${editorEventId}`;
    await expectNoViolations(page, base);
    await expectNoViolations(await context.newPage(), `${base}/editor`);
    await expectNoViolations(await context.newPage(), `/preview/${planner.organizationId}/${editorEventId}`, "'self'");
  });
});
