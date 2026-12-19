import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

// Cámara falsa de Chromium: pasa por el permiso y la Permissions-Policy reales.
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] } });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}
const GROUP = "Familia Entrada E2E";
const doorUrl = () => `/app/${e2eUsers().planner.organizationId}/events/${e2eUsers().rsvpEventId}/checkin`;

/** Pone una imagen frente a la cámara: el lector analiza un video real con ese QR. */
async function showToCamera(page: Page, image: string) {
  await page.evaluate(async (src) => {
    const picture = new Image();
    picture.src = src;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const context = canvas.getContext("2d")!;
    setInterval(() => {
      context.fillStyle = "#777";
      context.fillRect(0, 0, 1280, 720);
      context.drawImage(picture, 440, 160, 400, 400);
    }, 50);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(20);
  }, image);
}

test.describe.serial("pase y registro de entrada", () => {
  test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio");
  let passImage = "";

  test.describe("invitado", () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    test("recibe su pase al confirmar y lo conserva al volver", async ({ page }) => {
      const response = await page.goto(`/i/${e2eUsers().rsvpGroups.entrada!.token}`);
      expect(response!.headers()["permissions-policy"]).toContain("camera=()");
      const pass = page.getByTestId("access-pass");
      await expect(page.locator("#seccion-rsvp")).toBeVisible();
      await expect(pass).toHaveCount(0);
      for (const name of ["Elena Entrada", "Emilio Entrada"]) {
        await page.getByRole("group", { name: `Asistencia de ${name}` }).getByRole("button", { name: "Asistirá", exact: true }).click();
      }
      await page.getByRole("button", { name: "Enviar confirmación" }).click();
      await expect(pass).toContainText(`${GROUP} · 2 personas`);
      const image = pass.getByRole("img", { name: `Código QR del pase de ${GROUP}` });
      passImage = (await image.getAttribute("src"))!;
      expect(passImage).toMatch(/^data:image\/png;base64,/);
      await expect(pass.getByRole("link", { name: "Guardar pase" })).toHaveAttribute("download", "pase-de-acceso.png");
      await page.reload();
      await expect(image).toHaveAttribute("src", passImage);
    });
  });

  test.describe("puerta", () => {
    test.use({ storageState: PLANNER_STATE });

    test("escanea, registra en partes, avisa y deshace", async ({ page }) => {
      await page.goto(doorUrl().replace("/checkin", ""));
      await page.getByRole("link", { name: "Entrada", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Registro de entrada" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await showToCamera(page, passImage);
      await page.getByRole("button", { name: "Escanear pase" }).click();

      const group = page.getByTestId("door-group");
      const count = page.getByTestId("door-count");
      await expect(group.getByRole("heading", { name: GROUP })).toBeVisible();
      await expect(group).toContainText("2 personas confirmadas.");
      await expect(group).toContainText("Elena Entrada");
      await expect(count).toHaveText("2");

      await group.getByRole("button", { name: "Una menos" }).click();
      await group.getByRole("button", { name: "Registrar entrada de 1" }).click();
      await expect(page.getByText("Entró 1 persona.")).toBeVisible();
      await expect(group).toContainText("Ya entraron 1. Falta 1 persona.");
      await expect(page.getByTestId("door-totals")).toContainText("Ya entraron 1 ·");

      // Más de los confirmados: avisa, y nunca pasa de los 3 pases.
      await group.getByRole("button", { name: "Una más" }).click();
      await expect(group).toContainText("1 persona más de las que confirmaron.");
      await expect(group.getByRole("button", { name: "Una más" })).toBeDisabled();
      await group.getByRole("button", { name: "Registrar entrada de 2" }).click();
      await expect(group).toContainText("Ya entraron todas las personas de este pase.");
      await expect(group.getByRole("button", { name: /Registrar entrada/ })).toHaveCount(0);

      await group.getByRole("button", { name: "Deshacer" }).last().click();
      await expect(page.getByText("Registro deshecho.")).toBeVisible();
      await expect(count).toHaveText("1");
      await expect(page.getByTestId("door-totals")).toContainText("Ya entraron 1 ·");

      await page.goto(doorUrl().replace("/checkin", ""));
      await expect(page.getByTestId("event-dashboard")).toContainText("Ya entraron al evento");
    });

    test("un QR que no es un pase se explica; búsqueda por nombre de un invitado", async ({ page }) => {
      await page.goto(`${doorUrl()}`);
      await page.waitForLoadState("networkidle");
      const { planner, rsvpEventId } = e2eUsers();
      const general = await page.request.get(`/app/${planner.organizationId}/events/${rsvpEventId}/qr`);
      expect(general.ok()).toBe(true);
      await showToCamera(page, `data:image/png;base64,${(await general.body()).toString("base64")}`);
      await page.getByRole("button", { name: "Escanear pase" }).click();
      await expect(page.getByText(/Ese es el QR de la invitación, no el pase/)).toBeVisible();

      const search = page.getByLabel("O busca por nombre");
      await search.fill("zzzz");
      await expect(page.getByText("No hay nadie con ese nombre.")).toBeVisible();
      await search.fill("persona ajena");
      await page.getByTestId("door-results").getByRole("button", { name: /Grupo Ajeno RSVP/ }).click();
      await expect(page.getByTestId("door-group")).toContainText("No confirmó su asistencia.");
      await page.getByRole("button", { name: "Cerrar" }).click();
      await expect(search).toHaveValue("");
    });
  });
});

test.describe("pantalla de entrada", () => {
  test.use({ storageState: PLANNER_STATE });
  test("abre la cámara del dispositivo, cabe en la pantalla y no existe para otra organización", async ({ page }) => {
    const { other, otherEventId } = e2eUsers();
    await page.goto(doorUrl());
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Escanear pase" }).click();
    await expect(page.getByText("Pon el código dentro del cuadro")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByLabel("Cámara para leer el pase")).toHaveCount(0);
    await page.goto(`/app/${other.organizationId}/events/${otherEventId}/checkin`);
    await expect(page.getByRole("heading", { name: "Registro de entrada" })).toHaveCount(0);
  });
});
