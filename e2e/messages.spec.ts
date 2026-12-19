import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}
const GROUP = "Familia Compartir E2E";
const textOf = async (page: Page, name: string) =>
  decodeURIComponent((await page.getByRole("link", { name, exact: true }).getAttribute("href"))!.split("text=")[1]!);
/** Abre WhatsApp (simulado) y cierra la pestaña. */
async function send(page: Page, name: string) {
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name, exact: true }).click();
  await (await popup).close();
}

test.describe.serial("mensajes por WhatsApp", () => {
  test.skip(({ isMobile }) => isMobile, "Escritorio");

  test("invitar, recordar y avisar de un cambio", async ({ page }) => {
    await page.context().route("https://wa.me/**", (route) => route.fulfill({ contentType: "text/html", body: "<p>WhatsApp</p>" }));
    const { planner, rsvpEventId } = e2eUsers();
    const url = `/app/${planner.organizationId}/events/${rsvpEventId}/messages`;
    const todo = page.getByTestId("message-todo");
    const done = page.getByTestId("message-done");

    // Invitación: al abrir WhatsApp el grupo pasa a "Ya enviadas".
    await page.goto(`/app/${planner.organizationId}/events/${rsvpEventId}`);
    await page.getByRole("link", { name: "Mensajes" }).click();
    await expect(page.getByRole("heading", { name: "Mensajes", level: 2 })).toBeVisible();
    await page.goto(`${url}?tipo=recordatorio`);
    await expect(page.getByText(GROUP)).toHaveCount(0); // Sin invitación enviada no se recuerda.
    await page.goto(`${url}?tipo=invitacion`);
    await send(page, `Enviar invitación a ${GROUP}`);
    await expect(todo.getByText(GROUP)).toHaveCount(0);
    await page.getByText(/^Ya enviadas/).click();
    await expect(done.getByText(GROUP)).toBeVisible();

    // Recordatorio: tiene su propio texto y descansa 3 días.
    await page.getByRole("link", { name: /^Recordatorio/ }).click();
    const reminder = `Enviar recordatorio a ${GROUP}`;
    await expect(todo.getByText(GROUP)).toBeVisible();
    expect(await textOf(page, reminder)).toMatch(/¿.+ ayudan a confirmar antes del [\s\S]+\/i\/[A-Za-z0-9_-]{24}$/);
    await send(page, reminder);
    await expect(todo.getByText(GROUP)).toHaveCount(0);
    await page.getByText(/^Recordados en los últimos 3 días/).click();
    await page.getByRole("button", { name: `Marcar como no enviado a ${GROUP}` }).click();
    await expect(todo.getByText(GROUP)).toBeVisible();

    // Aviso de cambio: primero se escribe qué cambió.
    await page.getByRole("link", { name: /^Aviso de cambio/ }).click();
    await expect(page.getByLabel("¿Qué cambió?")).toBeVisible();
    await expect(todo).toHaveCount(0);
    await page.getByRole("button", { name: "Preparar el aviso" }).click();
    await expect(page.getByText("Escribe qué cambió, con 3 a 300 caracteres.")).toBeVisible();
    await page.getByLabel("¿Qué cambió?").fill("La recepción será a las 8:00 p. m.");
    await page.getByRole("button", { name: "Preparar el aviso" }).click();
    const change = `Avisar del cambio a ${GROUP}`;
    await expect(todo.getByText(GROUP)).toBeVisible();
    expect(await textOf(page, change)).toContain("La recepción será a las 8:00 p. m.");
    await send(page, change);
    await expect(todo.getByText(GROUP)).toHaveCount(0);

    // Un aviso nuevo vuelve a poner al grupo por avisar.
    await page.getByLabel("¿Qué cambió?").fill("Cambió el lugar.");
    await page.getByRole("button", { name: "Empezar un aviso nuevo" }).click();
    await expect(todo.getByText(GROUP)).toBeVisible();
    expect(await textOf(page, change)).toContain("Cambió el lugar.");
    await page.getByRole("button", { name: "Terminar este aviso" }).click();
    await expect(todo).toHaveCount(0);
    await expect(page.getByLabel("¿Qué cambió?")).toHaveValue("");
  });

  test("cada tipo de mensaje tiene su propio texto editable", async ({ page }) => {
    const { planner, rsvpEventId } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/${rsvpEventId}/messages?tipo=recordatorio`);
    await page.waitForLoadState("networkidle");
    await page.getByText("Cambiar el texto del mensaje").click();
    const editor = page.getByLabel("Mensaje", { exact: true });
    await expect(page.getByRole("button", { name: "{cambio}" })).toHaveCount(0);
    await editor.fill("¿Vienes, {grupo}? {enlace}");
    await page.getByRole("button", { name: "Guardar mensaje" }).click();
    await expect(page.getByText("Mensaje guardado.")).toBeVisible();
    expect(await textOf(page, `Enviar recordatorio a ${GROUP}`)).toMatch(/^¿Vienes, Familia Compartir E2E\? http/);
    await page.getByRole("link", { name: /^Aviso de cambio/ }).click();
    await expect(page.getByLabel("¿Qué cambió?")).toBeVisible();
    await page.getByText("Cambiar el texto del mensaje").click();
    await expect(page.getByRole("button", { name: "{cambio}" })).toBeVisible();
    await expect(editor).toHaveValue(/cambio en/);

    // Deja el grupo como estaba para las demás pruebas.
    await page.getByRole("link", { name: /^Recordatorio/ }).click();
    await expect(page.getByLabel("¿Qué cambió?")).toHaveCount(0);
    await page.getByText("Cambiar el texto del mensaje").click();
    await page.getByRole("button", { name: "Restablecer predeterminado" }).click();
    await expect(page.getByText("Se usará el mensaje predeterminado.")).toBeVisible();
    await page.getByRole("navigation", { name: "Tipo de mensaje" }).getByRole("link", { name: /^Invitación/ }).click();
    await page.getByText(/^Ya enviadas/).click();
    await page.getByRole("button", { name: `Marcar como no enviado a ${GROUP}` }).click();
    await expect(page.getByTestId("message-todo").getByText(GROUP)).toBeVisible();
  });
});

test("mensajes: 404 en otra organización y sin desbordes", async ({ page }) => {
  const { planner, other, otherEventId, rsvpEventId } = e2eUsers();
  await page.goto(`/app/${other.organizationId}/events/${otherEventId}/messages`);
  await expect(page.getByRole("heading", { name: "Mensajes", level: 2 })).toHaveCount(0);
  for (const tipo of ["invitacion", "recordatorio", "cambio"]) {
    await page.goto(`/app/${planner.organizationId}/events/${rsvpEventId}/messages?tipo=${tipo}`);
    await expect(page.getByRole("heading", { name: "Mensajes", level: 2 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
