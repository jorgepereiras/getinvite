import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const nextYear = new Date().getFullYear() + 1;

/** Flujo completo en serie: evento dado de alta por el equipo → ajustes → ubicación → fecha límite → publicar → archivar. */
test.describe.serial("eventos", () => {
  let eventUrl = "";

  test("ADR-032: el cliente no crea eventos; ve los que le dio de alta el equipo", async ({ page }, testInfo) => {
    const { planner, flowEvents } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}`);
    await expect(page.getByRole("link", { name: "Nuevo evento" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Crear evento" })).toHaveCount(0);
    await page.goto(`/app/${planner.organizationId}/events/new`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();

    const name = `Boda E2E ${testInfo.project.name}`;
    eventUrl = `/app/${planner.organizationId}/events/${flowEvents[testInfo.project.name]}`;
    await page.goto(eventUrl);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText("Borrador").first()).toBeVisible();
    await expect(page.getByText("Nota solo para el equipo")).toBeVisible();
  });

  test("ajustes: editar datos, agregar ubicación y fecha límite", async ({ page }) => {
    await page.goto(`${eventUrl}/editor?ajuste=fecha`);
    await page.getByText("Más opciones").click();
    await page.getByLabel(/^Nombre del evento/).fill("Boda E2E editada");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Los datos del evento se guardaron.")).toBeVisible();

    await page.goto(`${eventUrl}/editor?parte=location`);
    await page.getByLabel("Nombre del lugar").fill("Jardín Las Rosas");
    await page.getByLabel("Dirección").fill("Av. Siempre Viva 123, CDMX");
    await page.getByLabel("Enlace de Google Maps").fill("https://evil.example/maps");
    await page.getByRole("button", { name: "Agregar ubicación" }).click();
    await expect(page.getByText(/Pega un enlace de Google Maps/)).toBeVisible();
    await page.getByLabel("Enlace de Google Maps").fill("https://maps.app.goo.gl/abc123");
    await page.getByRole("button", { name: "Agregar ubicación" }).click();
    await expect(page.getByRole("main").getByText("Jardín Las Rosas").first()).toBeVisible();

    await page.goto(`${eventUrl}/editor?ajuste=confirmaciones`);
    await page.getByLabel("Fecha límite", { exact: true }).fill(`${nextYear}-07-01`);
    await page.getByRole("button", { name: "Guardar confirmaciones" }).click();
    await expect(page.getByText("La fecha límite debe ser anterior al inicio del evento.")).toBeVisible();
    await page.getByLabel("Fecha límite", { exact: true }).fill(`${nextYear}-05-15`);
    await page.getByRole("button", { name: "Guardar confirmaciones" }).click();
    await expect(page.getByText("Confirmaciones guardadas.")).toBeVisible();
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

  test("eliminar exige escribir el nombre y quita el evento", async ({ page }) => {
    await page.goto(`${eventUrl}/settings`);
    await page.getByRole("button", { name: "Eliminar evento" }).click();
    const dialog = page.getByRole("dialog", { name: "¿Eliminar este evento?" });
    await dialog.getByLabel(/Escribe el nombre del evento/).fill("Otro nombre");
    await dialog.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await expect(dialog.getByText("El nombre no coincide con el del evento.")).toBeVisible();

    await dialog.getByLabel(/Escribe el nombre del evento/).fill("Boda E2E editada");
    await dialog.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await expect(page.getByText("El evento se eliminó.")).toBeVisible({ timeout: 20_000 });
    // Solo lo visible en el contenido: Next conserva oculta la página anterior y su
    // anunciador de rutas (role="alert") puede guardar el título previo.
    await expect(page.getByRole("main").getByText("Boda E2E editada").filter({ visible: true })).toHaveCount(0);
    // El diálogo no deja bloqueada la página nueva.
    await page.getByRole("link", { name: /XV editor E2E/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "XV editor E2E" })).toBeVisible();

    await page.goto(eventUrl);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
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
