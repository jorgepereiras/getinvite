import { expect, test } from "@playwright/test";
import { totp } from "../src/test/totp";
import { PLANNER_STATE, readUsers, registerExtraUser } from "./fixtures";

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

  await test.step("alta de cliente: usuario + evento + suscripción, credenciales una sola vez", async () => {
    const run = Date.now().toString(36);
    const clientEmail = `test.e2e-cliente.${run}@example.test`;
    registerExtraUser(clientEmail);
    await page.goto("/admin/organizations");
    await page.getByRole("link", { name: "+ Nuevo cliente" }).click();
    await page.getByLabel("Nombre completo").fill("Ana Cliente");
    await page.getByLabel("Correo (será su usuario)").fill(clientEmail);
    await page.getByLabel("Nombre del evento").fill("Boda de Ana y Diego");
    await page.getByRole("textbox", { name: "Fecha", exact: true }).fill(`${new Date().getFullYear() + 1}-06-14`);
    await page.getByLabel("Referencia de pago").fill("Transferencia E2E");
    await page.getByRole("button", { name: "Crear cliente y evento" }).click();

    const card = page.getByTestId("client-credentials");
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("credential-email")).toHaveText(clientEmail);
    const password = (await page.getByTestId("credential-password").textContent())?.trim() ?? "";
    expect(password).toMatch(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);
    await expect(card.getByRole("link", { name: "Enviar por WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.+Contrase%C3%B1a%20temporal/);

    // La suscripción quedó activa y el superadmin NO es miembro de la organización del cliente
    await card.getByRole("link", { name: "Ver organización" }).click();
    await expect(page.getByText("Activa", { exact: true })).toBeVisible();
    await expect(page.getByText("Ref.: Transferencia E2E").first()).toBeVisible();
    const members = page.locator("section").filter({ has: page.getByRole("heading", { name: "Miembros" }) });
    await expect(members.getByRole("cell", { name: clientEmail })).toBeVisible();
    await expect(members.getByRole("cell", { name: superadmin.email })).toHaveCount(0);

    // El cliente entra con la contraseña temporal y debe crear la suya
    const browser = page.context().browser()!;
    const clientContext = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: "http://localhost:3000" });
    const clientPage = await clientContext.newPage();
    await clientPage.goto("/login");
    await clientPage.getByLabel("Correo electrónico").fill(clientEmail);
    await clientPage.getByRole("textbox", { name: "Contraseña", exact: true }).fill(password);
    await clientPage.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(clientPage).toHaveURL(/\/reset-password\?inicial=1$/, { timeout: 20_000 });
    await expect(clientPage.getByText("Antes de continuar, crea tu propia contraseña.")).toBeVisible();
    const newPassword = `Propia-${run}-2027`;
    await clientPage.getByRole("textbox", { name: "Nueva contraseña", exact: true }).fill(newPassword);
    await clientPage.getByRole("textbox", { name: "Confirma la contraseña" }).fill(newPassword);
    await clientPage.getByRole("button", { name: /Guardar/ }).click();
    await expect(clientPage.getByText("Tu contraseña se actualizó.")).toBeVisible({ timeout: 20_000 });
    await expect(clientPage.getByText("Boda de Ana y Diego")).toBeVisible();
    await expect(clientPage.getByRole("link", { name: "Nuevo evento" })).toHaveCount(0);
    await clientContext.close();
  });

  await test.step("usuarios: muestra el rol de superadmin", async () => {
    await page.goto(`/admin/users?q=${encodeURIComponent(superadmin.email)}`);
    await expect(page.getByRole("table")).toContainText("Superadmin");
  });
});
