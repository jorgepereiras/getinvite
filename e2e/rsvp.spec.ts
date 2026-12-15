import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const rsvp = (page: Page) => page.locator("#seccion-rsvp");

/** El invitado no necesita cuenta: contexto sin sesión. */
test.describe("confirmación de asistencia (invitado)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("un enlace inválido muestra una pantalla neutra", async ({ page }) => {
    await page.goto(`/i/${"x".repeat(24)}`);
    await expect(page.getByRole("heading", { name: "Este enlace no es válido" })).toBeVisible();
    await page.goto("/i/corto");
    await expect(page.getByRole("heading", { name: "Este enlace no es válido" })).toBeVisible();
  });

  test.describe.serial("flujo completo del grupo", () => {
    test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio");

    test("ve solo a su grupo, el saludo y los datos bancarios (D-06)", async ({ page }) => {
      const { rsvpGroups } = e2eUsers();
      await page.goto(`/i/${rsvpGroups.familia!.token}`);
      await expect(page.getByTestId("group-greeting")).toContainText("Familia Confirmación");
      await expect(page.getByTestId("group-greeting")).toContainText("3 lugares");
      await expect(rsvp(page).getByText("Roberto Confirma")).toBeVisible();
      await expect(rsvp(page).getByText("Lucía Confirma")).toBeVisible();
      await expect(page.getByText("Persona Ajena RSVP")).toHaveCount(0);
      await expect(page.getByTestId("bank-accounts")).toContainText("Titular E2E");
      await expect(page.getByRole("button", { name: "Copiar Cuenta" })).toBeVisible();
      // El enlace público genérico nunca muestra cuentas bancarias.
    });

    test("valida en el cliente y en el servidor; respeta la capacidad", async ({ page }) => {
      const { rsvpGroups } = e2eUsers();
      await page.goto(`/i/${rsvpGroups.familia!.token}`);
      await rsvp(page).getByRole("button", { name: "Enviar confirmación" }).click();
      await expect(rsvp(page).getByRole("alert")).toHaveText("Indica si cada persona asistirá.");

      const roberto = rsvp(page).getByRole("group", { name: "Asistencia de Roberto Confirma" });
      const lucia = rsvp(page).getByRole("group", { name: "Asistencia de Lucía Confirma" });
      await roberto.getByRole("button", { name: "Asistirá", exact: true }).click();
      await lucia.getByRole("button", { name: "Asistirá", exact: true }).click();
      // 3 pases − 2 asistentes = 1 acompañante
      await rsvp(page).getByRole("button", { name: /Agregar acompañante \(1 lugar\)/ }).click();
      await expect(rsvp(page).getByRole("button", { name: /Agregar acompañante/ })).toHaveCount(0);
      await rsvp(page).getByRole("button", { name: "Enviar confirmación" }).click();
      await expect(rsvp(page).getByRole("alert")).toHaveText("Escribe el nombre de cada acompañante.");
    });

    test("confirma con restricciones, acompañante y mensaje; ve el éxito y puede modificar", async ({ page }) => {
      const { rsvpGroups } = e2eUsers();
      await page.goto(`/i/${rsvpGroups.familia!.token}`);
      const roberto = rsvp(page).getByRole("group", { name: "Asistencia de Roberto Confirma" });
      await roberto.getByRole("button", { name: "Asistirá", exact: true }).click();
      await rsvp(page).getByLabel("Restricciones alimentarias (opcional)").first().fill("Vegetariano");
      await rsvp(page).getByRole("group", { name: "Asistencia de Lucía Confirma" }).getByRole("button", { name: "No asistirá" }).click();
      await rsvp(page).getByRole("button", { name: /Agregar acompañante/ }).click();
      await rsvp(page).getByLabel("Nombre del acompañante 1").fill("Diego Acompañante");
      await rsvp(page).getByLabel("Mensaje para los anfitriones (opcional)").fill("¡Ahí estaremos!");
      await rsvp(page).getByRole("button", { name: "Enviar confirmación" }).click();

      await expect(page.getByTestId("rsvp-done")).toContainText("¡Gracias por confirmar!");
      await expect(page.getByTestId("rsvp-done")).toContainText("Confirmaste 2 de 3 lugares.");

      // Al volver, ve su respuesta y puede modificarla (datos precargados).
      await page.reload();
      await expect(page.getByTestId("rsvp-done")).toContainText("Confirmaste 2 de 3 lugares.");
      await page.getByRole("button", { name: "Modificar respuesta" }).click();
      await expect(rsvp(page).getByLabel("Nombre del acompañante 1")).toHaveValue("Diego Acompañante");
      await expect(rsvp(page).getByRole("group", { name: "Asistencia de Roberto Confirma" }).getByRole("button", { name: "Asistirá", exact: true })).toHaveAttribute("aria-pressed", "true");
      await rsvp(page).getByRole("button", { name: "Quitar acompañante 1" }).click();
      await rsvp(page).getByRole("button", { name: "Enviar confirmación" }).click();
      await expect(page.getByTestId("rsvp-done")).toContainText("Confirmaste 1 de 3 lugares.");
    });

    test("invitación individual: pregunta simplificada", async ({ page }) => {
      const { rsvpGroups } = e2eUsers();
      await page.goto(`/i/${rsvpGroups.sola!.token}`);
      await expect(rsvp(page).getByText("¿Asistirás?")).toBeVisible();
      await rsvp(page).getByRole("button", { name: "Sí, asistiré" }).click();
      await rsvp(page).getByRole("button", { name: "Enviar confirmación" }).click();
      await expect(page.getByTestId("rsvp-done")).toContainText("Confirmaste 1 de 1 lugar.");
      // Tras confirmar: "Agregar a mi calendario" con el archivo público (sin el token).
      await expect(page.getByTestId("rsvp-done").getByRole("link", { name: "Agregar a mi calendario" })).toHaveAttribute("href", /^\/e\/rsvp-[a-z0-9]+\/calendario\.ics$/);
    });
  });
});

test.describe("confirmación en móvil", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("“Nadie de nuestro grupo podrá asistir”", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Solo móvil");
    const { rsvpGroups } = e2eUsers();
    await page.goto(`/i/${rsvpGroups.movil!.token}`);
    page.once("dialog", (dialog) => dialog.accept());
    await rsvp(page).getByRole("button", { name: "Nadie de nuestro grupo podrá asistir" }).click();
    await expect(page.getByTestId("rsvp-done")).toContainText("Gracias por avisarnos");
    await expect(page.getByTestId("rsvp-done").getByRole("link", { name: "Agregar a mi calendario" })).toHaveCount(0);
  });
});

test.describe("panel del organizador", () => {
  test.use({ storageState: PLANNER_STATE });

  test("el dashboard y la ficha del grupo reflejan las respuestas; registro manual", async ({ page, isMobile }) => {
    test.skip(isMobile, "Escritorio");
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}`;
    await page.goto(base);
    const dashboard = page.getByTestId("event-dashboard");
    await expect(dashboard).toContainText("Personas confirmadas");
    await expect(page.getByTestId("recent-activity")).toContainText("Familia Confirmación");

    await page.goto(`${base}/guests/${rsvpGroups.familia!.id}`);
    await expect(page.getByText("Restricciones: Vegetariano")).toBeVisible();
    await expect(page.getByText("“¡Ahí estaremos!”")).toBeVisible();
    await expect(page.getByTestId("rsvp-history")).toContainText("Invitado");

    await page.getByRole("button", { name: "Registrar respuesta" }).click();
    await page.getByLabel("Respuesta de Lucía Confirma").selectOption("attending");
    await page.getByRole("button", { name: "Guardar respuesta" }).click();
    await expect(page.getByText("Respuesta registrada.")).toBeVisible();
    await expect(page.getByTestId("rsvp-history")).toContainText("Organizador");

    // La lista se puede abrir filtrada desde el dashboard
    await page.goto(`${base}/guests?estado=responded`);
    await expect(page.getByRole("button", { name: /Respondieron/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("confirmaciones (P-14): actividad por día, filtros y exportación", async ({ page, isMobile }) => {
    test.skip(isMobile, "Escritorio");
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}`;
    await page.goto(base);
    await page.getByRole("link", { name: "Ver todas" }).click();
    await expect(page).toHaveURL(`${base}/responses`);
    await expect(page.getByRole("link", { name: "Confirmaciones", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Hoy" })).toBeVisible();

    const familia = page.getByTestId("response-card").filter({ hasText: "Familia Confirmación" });
    // La más reciente de la familia es el registro manual del organizador (prueba anterior).
    await expect(familia.first()).toContainText("Registrado por el equipo");
    await expect(familia.first()).toContainText("Modificó su respuesta");
    await expect(familia.last()).toContainText("confirmó 2 de 3 lugares");
    await expect(familia.last()).toContainText("“¡Ahí estaremos!”");
    await expect(familia.last()).toContainText("Roberto Confirma: Vegetariano");
    await expect(familia.last()).not.toContainText("Modificó su respuesta");
    await expect(page.getByTestId("response-card").filter({ hasText: "Sola" }).first()).toContainText("confirmó 1 de 1 lugar");

    await page.getByRole("link", { name: /^Con restricciones alimentarias/ }).click();
    await expect(page).toHaveURL(`${base}/responses?filtro=restricciones`);
    await expect(page.getByRole("link", { name: /^Con restricciones alimentarias/ })).toHaveAttribute("aria-current", "true");
    for (const card of await page.getByTestId("response-card").all()) {
      await expect(card.getByRole("list", { name: "Restricciones alimentarias" })).toBeVisible();
    }

    await page.goto(`${base}/responses?filtro=mensaje`);
    for (const card of await page.getByTestId("response-card").all()) {
      await expect(card.locator("blockquote")).toBeVisible();
    }

    // Parámetros manipulados: se ignoran sin error.
    await page.goto(`${base}/responses?filtro=%3Cscript%3E&mostrar=-5`);
    await expect(page.getByRole("link", { name: /^Todas/ })).toHaveAttribute("aria-current", "true");

    await expect(page.getByRole("link", { name: "Exportar CSV" })).toHaveAttribute("href", `${base}/guests/export`);
    await page.getByTestId("response-card").filter({ hasText: "Familia Confirmación" }).first().getByRole("link", { name: "Familia Confirmación" }).click();
    await expect(page).toHaveURL(`${base}/guests/${rsvpGroups.familia!.id}`);
  });

  test("confirmaciones: sin respuestas y aislamiento", async ({ page }) => {
    const { planner, guestsEventId, other, otherEventId } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/${guestsEventId}/responses`);
    await expect(page.getByRole("heading", { name: "Aún no hay respuestas" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir a invitados" })).toBeVisible();
    await page.goto(`/app/${other.organizationId}/events/${otherEventId}/responses`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });
});
