import { expect, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const CSV_OK = [
  "Grupo;Pases;Invitado;Niño;Principal;Teléfono;Etiqueta",
  "Familia Pérez;3;Juan Pérez;;sí;55 1234 5678;Novio",
  "Familia Pérez;3;Ana Pérez;sí;;;",
  "Carlos Soto;1;Carlos Soto;;;;Amigos",
].join("\r\n");
const CSV_BAD = ["grupo,pases,invitado", "Familia Mal,1,Uno Uno", "Familia Mal,1,Dos Dos", "X,30,"].join("\n");

/** Gestión completa en escritorio (pruebas en serie sobre el mismo evento). */
test.describe.serial("administración de invitados", () => {
  test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio; móvil se prueba aparte");
  let guestsUrl = "";

  test("estado vacío y alta de un grupo con invitados", async ({ page }) => {
    const { planner, guestsEventId } = e2eUsers();
    guestsUrl = `/app/${planner.organizationId}/events/${guestsEventId}/guests`;
    await page.goto(guestsUrl);
    await expect(page.getByRole("heading", { name: "Agrega a tus invitados" })).toBeVisible();

    await page.getByRole("link", { name: "Agregar un grupo" }).click();
    await page.getByLabel("Nombre del grupo").fill("Familia Hernández López");
    await page.getByLabel("Pases").fill("3");
    await page.getByLabel("Invitados con nombre (opcional)").fill("Roberto Hernández\nLucía López");
    await page.getByLabel("Teléfono (opcional)").fill("55 1234 5678");
    await page.getByLabel("Etiqueta (opcional)").fill("Novia");
    await page.getByRole("button", { name: "Crear grupo" }).click();

    await expect(page.getByRole("heading", { name: "Familia Hernández López" })).toBeVisible();
    await expect(page.getByText("Roberto Hernández", { exact: true })).toBeVisible();
    await expect(page.getByText("Acompañantes permitidos:")).toBeVisible();
    await expect(page.getByTestId("group-link")).toHaveText(/\/i\/[A-Za-z0-9_-]{24}$/);
  });

  test("validación del alta: más invitados que pases y nombres repetidos", async ({ page }) => {
    await page.goto(`${guestsUrl}/new`);
    await page.getByLabel("Nombre del grupo").fill("Familia Prueba");
    await page.getByLabel("Pases").fill("1");
    await page.getByLabel("Invitados con nombre (opcional)").fill("Ana Ruiz\nana  ruíz");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await expect(page.getByText(/está repetido/)).toBeVisible();
    await expect(page.getByText("Hay 2 invitados: necesitas al menos 2 pases.")).toBeVisible();
    // Conserva lo escrito
    await expect(page.getByLabel("Nombre del grupo")).toHaveValue("Familia Prueba");
  });

  test("agregar, duplicado en el grupo, principal, corrección y capacidad", async ({ page }) => {
    await page.goto(guestsUrl);
    await page.getByRole("link", { name: "Familia Hernández López", exact: true }).click();

    await page.getByRole("button", { name: "+ Agregar invitado" }).click();
    await page.getByLabel("Nombre completo").fill("LUCIA lopez");
    await page.getByRole("button", { name: "Agregar invitado" }).click();
    await expect(page.getByText(/Ya hay alguien con ese nombre en este grupo/)).toBeVisible();

    await page.getByLabel("Nombre completo").fill("Diego Hernández");
    await page.getByLabel("Es niño/a").check();
    await page.getByLabel("Invitado principal").check();
    await page.getByRole("button", { name: "Agregar invitado" }).click();
    await expect(page.getByText("★ Principal")).toBeVisible();
    await expect(page.getByText("Niño/a")).toBeVisible();
    await expect(page.getByText("Para agregar a alguien más, primero aumenta los pases del grupo.")).toBeVisible();

    // Principal opcional: cambiarlo a otro y luego quitarlo
    const row = (name: string) => page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
    await row("Roberto Hernández").getByRole("button", { name: "Hacer principal" }).click();
    await expect(page.getByText("Invitado principal actualizado.")).toBeVisible();
    await expect(row("Roberto Hernández").getByText("★ Principal")).toBeVisible();
    await expect(page.getByText("★ Principal")).toHaveCount(1);
    await row("Roberto Hernández").getByRole("button", { name: "Quitar como principal" }).click();
    await expect(page.getByText("El grupo ya no tiene invitado principal.")).toBeVisible();
    await expect(page.getByText("★ Principal")).toHaveCount(0);

    // Corrección de nombre
    await page.getByRole("button", { name: "Editar a Lucía López" }).click();
    await page.getByLabel("Nombre completo").fill("Lucía López Ruiz");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Lucía López Ruiz", { exact: true })).toBeVisible();

    // No se pueden reducir los pases por debajo de los invitados
    await page.getByLabel("Pases").fill("2");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText(/No puedes asignar menos pases/)).toBeVisible();
  });

  test("copiar y regenerar el enlace personal", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(guestsUrl);
    await page.getByRole("link", { name: "Familia Hernández López", exact: true }).click();
    const link = page.getByTestId("group-link");
    const before = await link.textContent();

    await page.getByRole("button", { name: "Copiar enlace de Familia Hernández López" }).click();
    await expect(page.getByText("✓ Copiado")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(before);

    await page.getByRole("button", { name: "Regenerar enlace" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Regenerar" }).click();
    await expect(page.getByText("Enlace regenerado. El anterior ya no funciona.")).toBeVisible();
    await expect(link).not.toHaveText(before ?? "");
  });

  test("homónimo en otro grupo: aviso y mover invitado", async ({ page }) => {
    await page.goto(`${guestsUrl}/new`);
    await page.getByLabel("Nombre del grupo").fill("Familia López");
    await page.getByLabel("Pases").fill("4");
    await page.getByLabel("Invitados con nombre (opcional)").fill("Roberto Hernández\nAna López");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await expect(page.getByText(/También hay alguien con este nombre en “Familia Hernández López”/)).toBeVisible();

    await page.getByRole("button", { name: "Mover a Ana López a otro grupo" }).click();
    await expect(page.getByRole("option", { name: "Familia Hernández López (sin pases libres)" })).toHaveAttribute("disabled", "");
    await page.getByRole("button", { name: "Cancelar" }).click();
  });

  test("lista: totales, búsqueda sin acentos y filtros", async ({ page }) => {
    await page.goto(guestsUrl);
    await expect(page.getByTestId("guest-totals")).toContainText("2 grupos · 7 pases · 5 invitados con nombre");
    await page.getByPlaceholder("Buscar por grupo o invitado").fill("lucia");
    await expect(page.getByRole("link", { name: "Familia Hernández López", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Familia López", exact: true })).toHaveCount(0);
    await page.getByPlaceholder("Buscar por grupo o invitado").fill("zzz");
    await expect(page.getByText("Ningún grupo coincide")).toBeVisible();
    await page.getByRole("button", { name: "Limpiar filtros" }).click();
    await page.getByRole("combobox", { name: "Filtrar por etiqueta" }).selectOption("Novia");
    await expect(page.getByRole("link", { name: "Familia López", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Sin respuesta/ })).toContainText("1");
  });

  test("importación CSV: errores por fila y luego importación correcta", async ({ page }) => {
    await page.goto(`${guestsUrl}/import`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: "Descargar plantilla" })).toHaveAttribute("download", "plantilla-invitados.csv");

    await page.locator('input[type="file"]').setInputFiles({ name: "malo.csv", mimeType: "text/csv", buffer: Buffer.from(CSV_BAD) });
    const errors = page.getByTestId("import-errors");
    await expect(errors).toContainText("Fila 2:");
    await expect(errors).toContainText("son menos que los invitados del grupo “Familia Mal” (2)");
    await expect(errors).toContainText("Fila 4:");
    await expect(page.getByRole("button", { name: /^Importar/ })).toHaveCount(0);

    await page.locator('input[type="file"]').setInputFiles({ name: "invitados.csv", mimeType: "text/csv", buffer: Buffer.from(`﻿${CSV_OK}`) });
    await expect(page.getByText("Se crearán 2 grupos y 3 invitados (4 pases).")).toBeVisible();
    await page.getByRole("button", { name: "Importar 2 grupos" }).click();
    await expect(page.getByText("Se crearon 2 grupos y 3 invitados.")).toBeVisible();
    await page.getByRole("link", { name: "Ver invitados" }).click();
    await expect(page.getByTestId("guest-totals")).toContainText("4 grupos · 11 pases");
    await expect(page.getByText("★ Juan Pérez · Ana Pérez")).toBeVisible();
  });

  test("exportación CSV de invitados y confirmaciones (S-13)", async ({ page }) => {
    await page.goto(guestsUrl);
    const link = page.getByRole("link", { name: "Exportar CSV" });
    await expect(link).toHaveAttribute("download", "");

    const response = await page.request.get(`${guestsUrl}/export`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.headers()["cache-control"]).toBe("private, no-store");
    expect(response.headers()["content-disposition"]).toMatch(/^attachment; filename="invitados-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.csv"$/);

    const csv = (await response.body()).toString("utf8");
    expect(csv.startsWith("﻿Grupo,Etiqueta,Teléfono,Pases,Invitado,Tipo,")).toBe(true);
    expect(csv).toContain("Familia Pérez,Novio,+52 55 1234 5678,3,Juan Pérez,Nominal,,Sí,Pendiente,");
    expect(csv).toContain("Familia Pérez,Novio,+52 55 1234 5678,3,Ana Pérez,Nominal,Sí,,Pendiente,");
    // Los enlaces personales son credenciales: no se exportan.
    expect(csv).not.toMatch(/\/i\/[A-Za-z0-9_-]{24}/);
  });

  test("un archivo que no es UTF-8 se rechaza con instrucciones", async ({ page }) => {
    await page.goto(`${guestsUrl}/import`);
    await page.waitForLoadState("networkidle"); // el input se conecta al hidratar
    const latin1 = Buffer.from([...Buffer.from("grupo,pases\nFamilia Pe"), 0xf1, ...Buffer.from("a,2\n")]);
    await page.locator('input[type="file"]').setInputFiles({ name: "excel.csv", mimeType: "text/csv", buffer: latin1 });
    await expect(page.getByText(/no está en UTF-8/)).toBeVisible();
  });

  test("eliminar un grupo con confirmación", async ({ page }) => {
    await page.goto(guestsUrl);
    await page.getByRole("link", { name: "Carlos Soto", exact: true }).click();
    await page.getByRole("button", { name: "Eliminar grupo" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Eliminar grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`${guestsUrl}$`));
    await expect(page.getByRole("link", { name: "Carlos Soto", exact: true })).toHaveCount(0);
  });
});

test.describe("invitados: aislamiento y móvil", () => {
  test("no se accede a grupos de otra organización ni de otro evento", async ({ page }) => {
    const { planner, other, otherEventId, otherGroupId, guestsEventId } = e2eUsers();
    await page.goto(`/app/${other.organizationId}/events/${otherEventId}/guests/${otherGroupId}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    // Grupo ajeno colocado bajo un evento propio
    await page.goto(`/app/${planner.organizationId}/events/${guestsEventId}/guests/${otherGroupId}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    await page.goto(`/app/${planner.organizationId}/events/${otherEventId}/guests`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });

  test("no se exportan invitados de otra organización ni sin sesión", async ({ page, browser }) => {
    const { planner, other, otherEventId, guestsEventId } = e2eUsers();
    expect((await page.request.get(`/app/${other.organizationId}/events/${otherEventId}/guests/export`)).status()).toBe(404);
    expect((await page.request.get(`/app/${planner.organizationId}/events/${otherEventId}/guests/export`)).status()).toBe(404);
    const anonymous = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const response = await anonymous.request.get(`http://localhost:3000/app/${planner.organizationId}/events/${guestsEventId}/guests/export`, { maxRedirects: 0 });
    expect([302, 307, 404]).toContain(response.status());
    expect(response.headers()["content-type"] ?? "").not.toContain("text/csv");
    await anonymous.close();
  });

  test("en móvil la lista se puede buscar", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Solo móvil");
    const { planner, guestsEventId } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/${guestsEventId}/guests/new`);
    await page.getByLabel("Nombre del grupo").fill("Familia Móvil Núñez");
    await page.getByLabel("Pases").fill("2");
    await page.getByRole("button", { name: "Crear grupo" }).click();
    await expect(page.getByRole("heading", { name: "Familia Móvil Núñez" })).toBeVisible();
    await page.getByRole("link", { name: "Invitados", exact: true }).first().click();
    await page.getByPlaceholder("Buscar por grupo o invitado").fill("movil nunez");
    await expect(page.getByRole("link", { name: "Familia Móvil Núñez", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Ver / })).toHaveCount(1);
  });
});
