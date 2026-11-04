import { expect, test as setup } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

/** Inicia sesión como `planner` una vez y guarda la sesión para las pruebas de eventos. */
setup("iniciar sesión como planner", async ({ page }) => {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(users.planner.email);
  await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill(users.planner.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/${users.planner.organizationId}`), { timeout: 20_000 });
  await page.context().storageState({ path: PLANNER_STATE });
});
