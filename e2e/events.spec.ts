import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

/** Selecciona un RadioCard haciendo clic en la tarjeta visible (como lo haría un usuario). */
async function chooseCard(page: Page, name: RegExp) {
  const card = page.locator("label").filter({ has: page.getByRole("radio", { name }) });
  await card.click();
  await expect(page.getByRole("radio", { name })).toBeChecked();
}

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const nextYear = new Date().getFullYear() + 1;

/** Flujo completo en serie: crear → diseño → ajustes → ubicación → fecha límite → publicar → archivar. */
test.describe.serial("eventos", () => {
  let eventUrl = "";

  test("crear un evento con el asistente guiado", async ({ page }, testInfo) => {
    const { planner } = e2eUsers();
    const name = `Boda E2E ${testInfo.project.name}`;

    await page.goto(`/app/${planner.organizationId}`);
    await page.getByRole("link", { name: "Crear mi primer evento" }).or(page.getByRole("link", { name: "Nuevo evento" })).first().click();
    await expect(page.getByText("Paso 1 de 3")).toBeVisible();

    // Paso 1: tipo
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await chooseCard(page, /^Boda/);
    await page.getByRole("button", { name: "Continuar" }).click();

    // Paso 2: datos (el enlace se propone a partir del nombre)
    await expect(page.getByText("Paso 2 de 3")).toBeVisible();
    await page.getByLabel("Nombre del evento").fill(name);
    await expect(page.getByLabel("Enlace de tu invitación")).toHaveValue(/^boda-e2e-/);
    const slug = `boda-e2e-${testInfo.project.name}-${Date.now().toString(36)}`;
    await page.getByLabel("Enlace de tu invitación").fill(slug);
    await expect(page.getByText("✓ Disponible")).toBeVisible({ timeout: 10_000 });
    await page.getByLabel("Fecha").fill(`${nextYear}-06-14`);
    await page.getByLabel("Hora de inicio").fill("18:00");
    await page.getByLabel("Descripción interna (opcional)").fill("Nota solo para el equipo");
    await page.getByRole("button", { name: "Crear evento" }).click();

    // Paso 3: diseño
    await expect(page.getByText("Paso 3 de 3")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("¡Tu evento se creó como borrador!")).toBeVisible();
    await expect(page.getByText("Celebration")).toHaveCount(0); // solo diseños para bodas
    await chooseCard(page, /^Romantic/);
    await page.getByRole("button", { name: "Usar este diseño" }).click();

    // Resumen
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Borrador").first()).toBeVisible();
    await expect(page.getByText("Nota solo para el equipo")).toBeVisible();
    await expect(page.getByText(`/e/${slug}`)).toBeVisible();
    eventUrl = page.url();
  });

  test("validación del asistente: fecha pasada y nombre corto", async ({ page }) => {
    const { planner } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/new`);
    await chooseCard(page, /^XV años/);
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByLabel("Nombre del evento").fill("XV");
    await page.getByLabel("Fecha").fill("2020-01-01");
    await page.getByRole("button", { name: "Crear evento" }).click();
    await expect(page.getByText("Escribe al menos 3 caracteres.")).toBeVisible();
    await expect(page.getByText("La fecha del evento debe ser futura.")).toBeVisible();
  });

  test("ajustes: editar datos, agregar ubicación y fecha límite", async ({ page }) => {
    await page.goto(`${eventUrl}/settings`);

    await page.getByLabel("Nombre del evento").fill("Boda E2E editada");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Los datos del evento se guardaron.")).toBeVisible();

    await page.getByLabel("Nombre del lugar").fill("Jardín Las Rosas");
    await page.getByLabel("Dirección").fill("Av. Siempre Viva 123, CDMX");
    await page.getByLabel("Enlace de Google Maps").fill("https://evil.example/maps");
    await page.getByRole("button", { name: "Agregar ubicación" }).click();
    await expect(page.getByText(/Pega un enlace de Google Maps/)).toBeVisible();
    await page.getByLabel("Enlace de Google Maps").fill("https://maps.app.goo.gl/abc123");
    await page.getByRole("button", { name: "Agregar ubicación" }).click();
    await expect(page.getByText("Jardín Las Rosas")).toBeVisible();

    await page.getByLabel("Fecha límite").fill(`${nextYear}-07-01`);
    await page.getByRole("button", { name: "Guardar fecha límite" }).click();
    await expect(page.getByText("La fecha límite debe ser anterior al inicio del evento.")).toBeVisible();
    await page.getByLabel("Fecha límite").fill(`${nextYear}-05-15`);
    await page.getByRole("button", { name: "Guardar fecha límite" }).click();
    await expect(page.getByText("Fecha límite guardada.")).toBeVisible();
  });

  test("resumen: checklist actualizado y publicar exige activación", async ({ page }) => {
    await page.goto(eventUrl);
    await expect(page.getByRole("heading", { level: 1, name: "Boda E2E editada" })).toBeVisible();
    await expect(page.getByText("3/4")).toBeVisible();
    await page.getByRole("button", { name: "Publicar" }).click();
    await expect(page.getByText(/Aún falta: activación de tu evento/)).toBeVisible();
  });

  test("archivar con confirmación deja el evento en solo lectura", async ({ page }) => {
    await page.goto(`${eventUrl}/settings`);
    await page.getByRole("button", { name: "Archivar evento" }).click();
    const dialog = page.getByRole("dialog", { name: "¿Archivar este evento?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Archivar evento" }).click();
    await dialog.getByRole("button", { name: "Sí, archivar" }).click();
    await expect(page.getByText("Este evento está archivado")).toBeVisible({ timeout: 20_000 });

    await page.goto(eventUrl);
    await expect(page.getByText("Evento archivado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar" })).toHaveCount(0);
  });

  test("el listado muestra el evento en Archivados", async ({ page }) => {
    const { planner } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}`);
    await page.getByText(/Archivados \(\d+\)/).click();
    await expect(page.getByText("Boda E2E editada").first()).toBeVisible();
  });
});

test.describe("aislamiento de eventos", () => {
  async function expectNotFound(page: Page, url: string) {
    await page.goto(url);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  }

  test("no puede ver ni editar un evento de otra organización", async ({ page }) => {
    const { planner, other, otherEventId } = e2eUsers();
    // Con su propia organización en la URL (el evento no pertenece a ella)
    await expectNotFound(page, `/app/${planner.organizationId}/events/${otherEventId}`);
    await expectNotFound(page, `/app/${planner.organizationId}/events/${otherEventId}/settings`);
    // Con la organización ajena en la URL
    await expectNotFound(page, `/app/${other.organizationId}/events/${otherEventId}`);
  });
});
