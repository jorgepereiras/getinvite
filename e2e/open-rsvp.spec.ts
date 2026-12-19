import { type Browser, expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

/**
 * Confirmación abierta (F-13): el organizador la activa, un visitante sin
 * enlace personal responde desde /e/{slug} y el organizador aprueba (grupo
 * nuevo o existente) o rechaza en Confirmaciones → Por revisar.
 */
function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const rsvp = (page: Page) => page.locator("#seccion-rsvp");

async function visitorSubmits(browser: Browser, slug: string, fill: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(`/e/${slug}`);
  await page.waitForLoadState("networkidle"); // el formulario se conecta al hidratar
  await fill(page);
  await rsvp(page).getByRole("button", { name: "Enviar respuesta" }).click();
  await expect(page.getByTestId("open-rsvp-done")).toContainText("los anfitriones la revisarán");
  await context.close();
}

async function setOpenRsvp(page: Page, base: string, enabled: boolean, max?: string) {
  await page.goto(`${base}/editor?ajuste=confirmaciones`);
  const checkbox = page.getByLabel("Permitir confirmar desde el enlace general");
  if (enabled) await checkbox.check();
  else await checkbox.uncheck();
  if (max) await page.getByLabel("Máximo de personas por respuesta").selectOption(max);
  await page.getByRole("button", { name: "Guardar confirmaciones" }).click();
  await expect(page.getByText("Confirmaciones guardadas.")).toBeVisible();
}

test.describe.serial("confirmación abierta desde el enlace general", () => {
  test.use({ storageState: PLANNER_STATE });
  test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio");

  let base = "";
  let slug = "";

  test("desactivada: el enlace general pide usar el enlace personal", async ({ page }) => {
    const { planner, rsvpEventId } = e2eUsers();
    base = `/app/${planner.organizationId}/events/${rsvpEventId}`;
    slug = `rsvp-${planner.id.slice(0, 8)}`;
    await page.goto(`/e/${slug}`);
    await expect(rsvp(page)).toContainText("Usa el enlace personal que recibiste");
    await expect(rsvp(page).getByRole("button", { name: "Enviar respuesta" })).toHaveCount(0);
    // Sin confirmación abierta no hay pestaña "Por revisar".
    await page.goto(`${base}/responses`);
    await expect(page.getByRole("link", { name: /Por revisar/ })).toHaveCount(0);
  });

  test("el organizador la activa y un visitante responde con acompañante", async ({ page, browser }) => {
    await setOpenRsvp(page, base, true, "3");
    // No se marca la invitación como "con cambios sin publicar".
    await page.goto(`${base}/editor`);
    await expect(page.getByText("Publicada y al día")).toBeVisible();

    await visitorSubmits(browser, slug, async (visitor) => {
      const form = rsvp(visitor);
      await form.getByRole("button", { name: "Enviar respuesta" }).click();
      await expect(form.getByRole("alert")).toHaveText("Escribe tu nombre y apellido.");
      await form.getByLabel("Tu nombre y apellido").fill("Carlos Abierto");
      await form.getByRole("button", { name: "Sí, asistiré" }).click();
      await form.getByLabel("¿Cuántas personas asistirán, contándote?").selectOption("2");
      await form.getByRole("button", { name: "Enviar respuesta" }).click();
      await expect(form.getByRole("alert")).toHaveText("Escribe el nombre de cada acompañante.");
      await form.getByLabel("Nombre del acompañante 1").fill("Rosa Abierta");
      await form.getByLabel("Teléfono (opcional)").fill("55 8765 4321");
      await form.getByLabel("Mensaje para los anfitriones (opcional)").fill("¡Gracias por la invitación!");
    });
  });

  test("por revisar: no suma confirmados; aprobar crea un grupo", async ({ page }) => {
    await page.goto(base);
    const pendingLink = page.getByTestId("open-rsvp-pending");
    await expect(pendingLink).toContainText("1 respuesta por revisar");
    await pendingLink.click();
    await expect(page).toHaveURL(`${base}/responses?tab=review`);
    await expect(page.getByRole("link", { name: "Por revisar (1)" })).toHaveAttribute("aria-current", "page");

    const card = page.getByTestId("review-card").filter({ hasText: "Carlos Abierto" });
    await expect(card).toContainText("2 personas · Asistirá");
    await expect(card).toContainText("Acompañantes: Rosa Abierta");
    await expect(card).toContainText("+52 55 8765 4321");
    await expect(card).toContainText("“¡Gracias por la invitación!”");
    await card.getByRole("button", { name: "Aprobar como grupo nuevo" }).click();
    await expect(page.getByRole("heading", { name: "No hay solicitudes pendientes" })).toBeVisible();
    await page.getByText(/Revisadas recientemente/).click();
    await expect(page.getByTestId("reviewed-list")).toContainText("Carlos Abierto · Aprobada");

    await page.getByTestId("reviewed-list").getByRole("link", { name: "Carlos Abierto" }).click();
    await expect(page.getByRole("heading", { name: "Carlos Abierto" })).toBeVisible();
    await expect(page.getByText("Rosa Abierta")).toBeVisible();

    await page.goto(`${base}/responses`);
    await expect(page.getByTestId("response-card").filter({ hasText: "Carlos Abierto" })).toContainText("Confirmación abierta");
  });

  test("sugerencia de grupo existente y vinculación (S-15)", async ({ page, browser }) => {
    // Grupo propio de esta prueba (no altera los grupos de otras pruebas).
    await page.goto(`${base}/guests/new`);
    await page.getByLabel("Nombre del grupo").fill("Familia Vínculo");
    await page.getByLabel("Pases").fill("3");
    await page.getByLabel("Invitados con nombre (opcional)").fill("Pablo Vínculo\nMarta Vínculo");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await expect(page.getByRole("heading", { name: "Familia Vínculo" })).toBeVisible();
    const groupUrl = page.url();

    await visitorSubmits(browser, slug, async (visitor) => {
      await rsvp(visitor).getByLabel("Tu nombre y apellido").fill("pablo vinculo");
      await rsvp(visitor).getByRole("button", { name: "Sí, asistiré" }).click();
    });
    await page.goto(`${base}/responses?tab=review`);
    const card = page.getByTestId("review-card").filter({ hasText: "pablo vinculo" });
    await expect(card).toContainText("Parecido a");
    await expect(card.getByRole("link", { name: "Pablo Vínculo (Familia Vínculo)" })).toBeVisible();
    await card.getByRole("button", { name: "Agregar a un grupo…" }).click();
    await expect(card.getByLabel("Grupo")).toHaveValue(groupUrl.split("/").at(-1)!);
    await card.getByRole("button", { name: "Agregar al grupo" }).click();
    await expect(page.getByRole("heading", { name: "No hay solicitudes pendientes" })).toBeVisible();

    // Se reconoció al invitado existente: no se duplica y queda confirmado.
    await page.goto(groupUrl);
    await expect(page.getByText("Pablo Vínculo", { exact: true })).toHaveCount(1);
    await expect(page.getByText("pablo vinculo", { exact: true })).toHaveCount(0);
  });

  test("rechazar pide confirmación y no agrega invitados", async ({ page, browser }) => {
    await visitorSubmits(browser, slug, async (visitor) => {
      await rsvp(visitor).getByLabel("Tu nombre y apellido").fill("Persona Rechazada");
      await rsvp(visitor).getByRole("button", { name: "No podré" }).click();
    });
    await page.goto(`${base}/responses?tab=review`);
    const card = page.getByTestId("review-card").filter({ hasText: "Persona Rechazada" });
    await expect(card).toContainText("No asistirá");
    await card.getByRole("button", { name: "Rechazar" }).click();
    await card.getByRole("button", { name: "Sí, rechazar" }).click();
    await expect(page.getByRole("heading", { name: "No hay solicitudes pendientes" })).toBeVisible();
    await page.goto(`${base}/guests`);
    await page.getByPlaceholder("Buscar por grupo o invitado").fill("Persona Rechazada");
    await expect(page.getByText("Ningún grupo coincide")).toBeVisible();
  });

  test("al desactivarla, el servidor rechaza envíos de formularios ya abiertos", async ({ page, browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await context.newPage();
    await visitor.goto(`/e/${slug}`);
    await visitor.waitForLoadState("networkidle");
    await setOpenRsvp(page, base, false);
    await rsvp(visitor).getByLabel("Tu nombre y apellido").fill("Llegó Tarde");
    await rsvp(visitor).getByRole("button", { name: "No podré" }).click();
    await rsvp(visitor).getByRole("button", { name: "Enviar respuesta" }).click();
    await expect(rsvp(visitor).getByRole("alert")).toContainText("no recibe confirmaciones sin enlace personal");
    await context.close();
    // La pestaña sigue visible porque hubo solicitudes, con el aviso de desactivada.
    await page.goto(`${base}/responses?tab=review`);
    await expect(page.getByText(/La confirmación abierta está desactivada/)).toBeVisible();
  });
});
