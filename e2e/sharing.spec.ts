import { expect, type Page, test } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

/** Lee el QR que devuelve el servidor (como la cámara de un celular). */
async function readQr(page: Page, url: string): Promise<string | null> {
  const response = await page.request.get(url);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const image = PNG.sync.read(await response.body());
  return jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data ?? null;
}

/** WhatsApp se abre en otra pestaña: se simula para no salir a internet. */
async function stubWhatsApp(page: Page) {
  await page.context().route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>WhatsApp</p>" }));
}

test.describe.serial("distribución de invitaciones", () => {
  test.skip(({ isMobile }) => isMobile, "Escritorio");

  test("enlace personal: copiar, QR legible solo con la URL y descarga PNG", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}/guests/${rsvpGroups.compartir!.id}`;
    await page.goto(base);
    const link = (await page.getByTestId("group-link").textContent())!.trim();
    expect(link).toMatch(/\/i\/[A-Za-z0-9_-]{24}$/);

    await page.getByRole("button", { name: "Copiar enlace de Familia Compartir E2E" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    await expect(page.getByTestId("qr-image")).toBeVisible();
    expect(await page.getByTestId("qr-image").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await readQr(page, `${base}/qr`)).toBe(link);

    const download = await page.request.get(`${base}/qr?download=1`);
    expect(download.headers()["content-disposition"]).toBe('attachment; filename="qr-familia-compartir-e2e.png"');
    await expect(page.getByRole("link", { name: "Descargar QR" })).toHaveAttribute("download", "");
  });

  test("WhatsApp: mensaje prellenado al teléfono del grupo y marca de enviado", async ({ page }) => {
    await stubWhatsApp(page);
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}/guests/${rsvpGroups.compartir!.id}`;
    await page.goto(base);
    const link = (await page.getByTestId("group-link").textContent())!.trim();
    const whatsapp = page.getByRole("link", { name: "Enviar por WhatsApp a Familia Compartir E2E" });
    const href = (await whatsapp.getAttribute("href"))!;
    expect(href).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/);
    const text = decodeURIComponent(href.split("text=")[1]!);
    expect(text).toContain("Familia Compartir E2E");
    expect(text).toContain("2 lugar(es)");
    expect(text).toContain(link);

    const popup = page.waitForEvent("popup");
    await whatsapp.click();
    await (await popup).close();
    await expect(page.getByRole("button", { name: "Marcar como no enviado" })).toBeVisible();
    await page.getByRole("button", { name: "Marcar como no enviado" }).click();
    await expect(page.getByRole("button", { name: "Marcar como enviado" })).toBeVisible();
  });

  test("mensaje personalizable con variables, validación y vista previa", async ({ page }) => {
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const settings = `/app/${planner.organizationId}/events/${rsvpEventId}/settings`;
    await page.goto(`${settings}#whatsapp`);
    await page.waitForLoadState("networkidle"); // editor controlado: escribir tras hidratar
    const editor = page.getByLabel("Mensaje", { exact: true });
    await editor.fill("Hola {nombre}, sin enlace");
    await expect(editor).toHaveValue("Hola {nombre}, sin enlace");
    await expect(page.getByText("El mensaje debe incluir {enlace}.")).toBeVisible();
    await expect(page.getByText("Variables no válidas: {nombre}.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar mensaje" })).toBeDisabled();

    await editor.fill("¡Hola ");
    await page.getByRole("button", { name: "{grupo}" }).click();
    await editor.press("End");
    await editor.pressSequentially("! Te esperamos: ");
    await page.getByRole("button", { name: "{enlace}" }).click();
    await expect(page.getByTestId("template-preview")).toContainText("¡Hola Familia Hernández López! Te esperamos: http");
    await page.getByRole("button", { name: "Guardar mensaje" }).click();
    await expect(page.getByText("Mensaje guardado.")).toBeVisible();

    await page.goto(`/app/${planner.organizationId}/events/${rsvpEventId}/guests/${rsvpGroups.compartir!.id}`);
    const href = await page.getByRole("link", { name: "Enviar por WhatsApp a Familia Compartir E2E" }).getAttribute("href");
    expect(decodeURIComponent(href!.split("text=")[1]!)).toMatch(/^¡Hola Familia Compartir E2E! Te esperamos: http.+\/i\//);

    await page.goto(`${settings}#whatsapp`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Restablecer predeterminado" }).click();
    await expect(page.getByText("Se usará el mensaje predeterminado.")).toBeVisible();
  });

  test("revocación: regenerar invalida el enlace anterior y su QR", async ({ page, browser }) => {
    const { planner, rsvpEventId, rsvpGroups } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}/guests/${rsvpGroups.compartir!.id}`;
    await page.goto(base);
    const oldLink = (await page.getByTestId("group-link").textContent())!.trim();
    await page.getByRole("button", { name: "Regenerar enlace" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Regenerar" }).click();
    await expect(page.getByText("Enlace regenerado. El anterior ya no funciona.")).toBeVisible();
    await expect(page.getByTestId("group-link")).not.toHaveText(oldLink);
    const newLink = (await page.getByTestId("group-link").textContent())!.trim();
    expect(await readQr(page, `${base}/qr`)).toBe(newLink);

    const guest = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const guestPage = await guest.newPage();
    await guestPage.goto(new URL(oldLink).pathname.replace(/^/, "http://localhost:3000"));
    await expect(guestPage.getByRole("heading", { name: "Este enlace no es válido" })).toBeVisible();
    await guestPage.goto(new URL(newLink).pathname.replace(/^/, "http://localhost:3000"));
    await expect(guestPage.getByTestId("group-greeting")).toContainText("Familia Compartir E2E");
    await guest.close();
  });

  test("enlace público: copiar, QR con /e/{slug} y WhatsApp sin destinatario", async ({ page }) => {
    const { planner, rsvpEventId } = e2eUsers();
    const base = `/app/${planner.organizationId}/events/${rsvpEventId}`;
    await page.goto(base);
    const card = page.getByTestId("public-share");
    await expect(card).toContainText("/e/rsvp-");
    const href = await card.getByRole("link", { name: "Compartir el enlace general por WhatsApp" }).getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const decoded = await readQr(page, `${base}/qr`);
    expect(decoded).toMatch(/\/e\/rsvp-[a-z0-9]+$/);
    expect(decodeURIComponent(href!.split("text=")[1]!)).toContain(decoded!);
  });
});

test.describe("QR: autorización", () => {
  test("no se genera el QR de un grupo de otra organización ni sin sesión", async ({ page, browser }) => {
    const { planner, other, otherEventId, otherGroupId, rsvpEventId, rsvpGroups } = e2eUsers();
    expect((await page.request.get(`/app/${other.organizationId}/events/${otherEventId}/guests/${otherGroupId}/qr`)).status()).toBe(404);
    expect((await page.request.get(`/app/${planner.organizationId}/events/${rsvpEventId}/guests/${otherGroupId}/qr`)).status()).toBe(404);
    const anonymous = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const response = await anonymous.request.get(`http://localhost:3000/app/${planner.organizationId}/events/${rsvpEventId}/guests/${rsvpGroups.compartir!.id}/qr`, { maxRedirects: 0 });
    expect([302, 307, 404]).toContain(response.status());
    expect(response.headers()["content-type"] ?? "").not.toContain("image/png");
    await anonymous.close();
  });
});
