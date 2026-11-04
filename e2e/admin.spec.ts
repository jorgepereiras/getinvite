import { expect, test } from "@playwright/test";
import { totp } from "../src/test/totp";
import { PLANNER_STATE, readUsers } from "./fixtures";

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

test.describe("panel de administración: acceso", () => {
  test.use({ storageState: PLANNER_STATE });

  test("un usuario sin rol de plataforma recibe 404 en /admin y /admin/mfa", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    await page.goto("/admin/mfa");
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });

  test("sin sesión, /admin pide iniciar sesión y vuelve después", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
    await context.close();
  });
});

/** Flujo completo del superadmin (escritorio): MFA → panel → modo soporte → bitácora. */
test("superadmin: verificación en dos pasos, búsqueda, modo soporte y bitácora", async ({ page, isMobile }) => {
  test.skip(isMobile, "Flujo completo en escritorio");
  test.setTimeout(120_000);
  const { superadmin, planner, guestsEventId } = e2eUsers();

  await test.step("iniciar sesión y activar MFA", async () => {
    await page.goto("/login?next=%2Fadmin");
    await page.getByLabel("Correo electrónico").fill(superadmin.email);
    await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill(superadmin.password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(/\/admin\/mfa$/, { timeout: 20_000 });
    const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    expect(secret).toMatch(/^[A-Z2-7]+=*$/);

    await page.getByLabel("Código de verificación").fill("000000");
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page.getByText(/Código incorrecto o vencido/)).toBeVisible();

    await page.getByLabel("Código de verificación").fill(totp(secret));
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Resumen de la plataforma" })).toBeVisible();
    await expect(page.getByTestId("admin-metrics")).toContainText("Organizaciones");
  });

  await test.step("buscar la organización de un cliente", async () => {
    await page.getByRole("navigation", { name: "Administración" }).getByRole("link", { name: "Organizaciones" }).click();
    await page.getByPlaceholder("Buscar organizaciones").fill(planner.email);
    await page.getByRole("button", { name: "Buscar" }).click();
    await page.getByRole("link", { name: "Planner E2E" }).click();
    await expect(page.getByRole("heading", { name: "Planner E2E" })).toBeVisible();
    await expect(page.getByRole("cell", { name: planner.email })).toBeVisible();
    await expect(page.getByText("Boda invitados E2E")).toBeVisible();
  });

  await test.step("modo soporte: acceso de owner con aviso visible", async () => {
    await page.getByRole("button", { name: "Abrir en modo soporte" }).click();
    await expect(page).toHaveURL(new RegExp(`/app/${planner.organizationId}$`));
    await expect(page.getByRole("status").filter({ hasText: "Modo soporte" })).toContainText("Planner E2E");
    await page.goto(`/app/${planner.organizationId}/events/${guestsEventId}/guests`);
    await expect(page.getByRole("heading", { name: "Invitados", exact: true })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Modo soporte" })).toBeVisible();
  });

  await test.step("la bitácora registra la entrada y las lecturas sensibles", async () => {
    await page.goto("/admin/audit");
    const table = page.getByRole("table");
    await expect(table).toContainText("Entró en modo soporte");
    await expect(table).toContainText("Vio la lista de invitados");
    await expect(table).toContainText(superadmin.email);
  });

  await test.step("usuarios: muestra el rol de superadmin", async () => {
    await page.goto(`/admin/users?q=${encodeURIComponent(superadmin.email)}`);
    await expect(page.getByRole("table")).toContainText("Superadmin");
  });
});
