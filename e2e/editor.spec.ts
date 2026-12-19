import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

test.use({ storageState: PLANNER_STATE });

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

const preview = (page: Page) => page.frameLocator('iframe[title="Vista previa de la invitación"]');
// PNG 1×1 válido: el editor lo convierte a WebP en el navegador antes de subirlo.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

/** El editor completo (panel + vista previa en paralelo) se prueba en escritorio. */
test.describe.serial("editor de invitaciones", () => {
  test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio; móvil se prueba aparte");
  let editorUrl = "";

  test("editar textos con vista previa en vivo y guardar en el borrador", async ({ page }) => {
    const { planner, editorEventId } = e2eUsers();
    editorUrl = `/app/${planner.organizationId}/events/${editorEventId}/editor`;
    await page.goto(editorUrl);
    await expect(page.getByText("Borrador guardado")).toBeVisible();

    await page.getByRole("button", { name: /^Portada/ }).click();
    await page.getByLabel("Nombres").fill("Mariana Ríos");
    await expect(page.getByText("Cambios sin guardar")).toBeVisible();
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");

    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Cambios guardados en el borrador.")).toBeVisible();
    await expect(page.getByText("Borrador guardado")).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: /^Portada/ }).click();
    await expect(page.getByLabel("Nombres")).toHaveValue("Mariana Ríos");
  });

  test("validación: una sección inválida bloquea el guardado; descartar restaura", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Anfitriones/ }).click();
    await page.getByRole("button", { name: "+ Agregar grupo de personas" }).click();
    await expect(page.getByText("Revisa esta sección")).toBeVisible();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Corrige las secciones marcadas antes de guardar.")).toBeVisible();

    await page.getByRole("button", { name: "Descartar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Descartar cambios" }).click();
    await expect(page.getByText("Borrador guardado")).toBeVisible();
    await expect(page.getByText("Revisa esta sección")).toHaveCount(0);
  });

  test("reordenar y mostrar/ocultar secciones se refleja en la vista previa", async ({ page }) => {
    await page.goto(editorUrl);
    const order = async () =>
      preview(page).locator("section[id^='seccion-']").evaluateAll((nodes) => nodes.map((node) => node.id));

    await expect.poll(async () => (await order()).indexOf("seccion-countdown")).toBeGreaterThan(-1);
    const before = await order();
    expect(before.indexOf("seccion-event-details")).toBeLessThan(before.indexOf("seccion-countdown"));

    await page.getByRole("button", { name: "Subir Cuenta regresiva" }).click();
    await expect.poll(async () => {
      const after = await order();
      return after.indexOf("seccion-countdown") < after.indexOf("seccion-event-details");
    }).toBe(true);

    await page.getByRole("switch", { name: "Mostrar Cuenta regresiva" }).uncheck();
    await expect(preview(page).locator("#seccion-countdown")).toHaveCount(0);
    await page.getByRole("switch", { name: "Mostrar Cuenta regresiva" }).check();

    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Cambios guardados en el borrador.")).toBeVisible();
  });

  test("diseño: paleta y tipografía permitidas", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("tab", { name: "Diseño" }).click();
    await page.getByText("Lila", { exact: true }).click();
    await expect(preview(page).locator("[data-invitation]")).toHaveAttribute("style", /--inv-accent:\s*#6A3BA6/i);
    await page.getByText("Pop", { exact: true }).click();
    await expect(preview(page).locator("[data-invitation]")).toHaveAttribute("style", /--inv-font-display:\s*var\(--font-abril\)/);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Cambios guardados en el borrador.")).toBeVisible();
  });

  test("cambiar la foto de portada (optimizada en el navegador y verificada en el servidor)", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Portada/ }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Foto agregada.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("★ Portada")).toBeVisible();
    await expect(preview(page).locator("#portada img")).toHaveAttribute("src", /event-media\/org\/.+-1600\.webp$/);
    await expect(preview(page).locator("#portada img")).toHaveAttribute("srcset", /-800\.webp 800w, .+-1600\.webp 1600w/);
  });

  test("un archivo que no es imagen se rechaza con su mensaje y no se sube", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Portada/ }).click();
    const before = await page.getByRole("button", { name: /como portada/ }).count();
    await page.locator('input[type="file"]').setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<?php echo 'no soy una imagen'; ?>") });
    const queue = page.getByRole("list", { name: "Fotos en proceso" });
    await expect(queue.getByText("Usa una foto JPG, PNG o WebP.")).toBeVisible();
    await queue.getByRole("button", { name: "Descartar foto.jpg" }).click();
    await expect(queue).toHaveCount(0);
    await expect(page.getByRole("button", { name: /como portada/ })).toHaveCount(before);
  });

  test("respaldo JPEG cuando el navegador no codifica WebP (Safari/iOS)", async ({ page }) => {
    // Emula Safari: toBlob("image/webp") devuelve PNG.
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        return original.call(this, callback, type === "image/webp" ? "image/png" : type, quality);
      };
    });
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Portada/ }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: "iphone.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Foto agregada.")).toBeVisible({ timeout: 30_000 });
    await expect(preview(page).locator("#portada img")).toHaveAttribute("src", /-1600\.jpg$/);
  });

  test("eliminar una foto desde la portada", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Portada/ }).click();
    const photos = page.getByRole("button", { name: "Eliminar foto" });
    const before = await photos.count();
    expect(before).toBeGreaterThan(0);
    page.once("dialog", (dialog) => dialog.accept());
    await photos.first().click();
    await expect(page.getByText("Foto eliminada.")).toBeVisible();
    await expect(photos).toHaveCount(before - 1);
  });

  test("fotos por sección: ilustración, foto de fondo, varias fotos, orden y quitar", async ({ page }) => {
    await page.goto(editorUrl);
    // Introducción: sin foto, la ilustración del diseño.
    await page.getByRole("button", { name: /^Introducción/ }).click();
    await page.getByLabel("Mostrar en la invitación").check();
    await page.getByLabel("Mensaje de bienvenida").fill("Acompáñanos a celebrar.");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Cambios guardados en el borrador.")).toBeVisible();
    const intro = preview(page).locator("#seccion-intro");
    await expect(intro.getByTestId("template-backdrop")).toBeAttached();
    await page.locator('input[type="file"]').setInputFiles({ name: "fondo.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Fotos de la sección actualizadas.")).toBeVisible({ timeout: 30_000 });
    await expect(intro.locator("img")).toHaveAttribute("src", /-800\.webp$/);
    await expect(intro.getByTestId("template-backdrop")).toHaveCount(0);

    // Historia: dos fotos de una vez, reordenar y quitar.
    await page.getByRole("button", { name: "← Todas las secciones" }).click();
    await page.getByRole("button", { name: /^Historia/ }).click();
    await page.getByLabel("Mostrar en la invitación").check();
    await page.locator('input[type="file"]').setInputFiles([
      { name: "uno.png", mimeType: "image/png", buffer: PNG },
      { name: "dos.png", mimeType: "image/png", buffer: PNG },
    ]);
    await expect(page.getByText("Fotos de la sección (2 de 6)")).toBeVisible({ timeout: 30_000 });
    const photos = preview(page).locator("#seccion-story").getByTestId("section-photos").locator("img");
    await expect(photos).toHaveCount(2);
    const first = await photos.first().getAttribute("src");
    await page.getByRole("button", { name: "Bajar en la sección" }).first().click();
    await expect(photos.last()).toHaveAttribute("src", first!);
    await page.getByRole("button", { name: "Quitar de la sección" }).last().click();
    await expect(photos).toHaveCount(1);
    // Quitarla de la sección no la elimina del evento.
    await expect(page.getByRole("button", { name: "Usar en esta sección" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Cambios guardados en el borrador.")).toBeVisible();
  });

  test("confirma antes de salir con cambios sin guardar", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Cierre/ }).click();
    await page.getByLabel("Firma").fill("Con cariño");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("link", { name: "Resumen" }).click();
    await expect(page).toHaveURL(new RegExp(`${editorUrl}$`));
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("link", { name: "Resumen" }).click();
    await expect(page).not.toHaveURL(/\/editor$/);
  });

  test("separación borrador / publicación", async ({ page }) => {
    const { editorSlug } = e2eUsers();
    // Antes de publicar: no disponible públicamente
    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();

    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await expect(page.getByText("¡Listo! Tus invitados ya ven la versión publicada.")).toBeVisible({ timeout: 20_000 });

    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");

    // Cambio guardado en el borrador: la invitación pública NO cambia
    await page.goto(editorUrl);
    await page.getByRole("button", { name: /^Portada/ }).click();
    await page.getByLabel("Nombres").fill("Mariana R.");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Hay cambios sin publicar")).toBeVisible({ timeout: 20_000 });
    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");

    // Publicar cambios
    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Publicar cambios" }).click();
    await expect(page.getByText("¡Listo! Tus invitados ya ven la versión publicada.")).toBeVisible({ timeout: 20_000 });
    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana R.");
  });
});

test.describe("editor: autorización y móvil", () => {
  test("no puede abrir el editor de un evento de otra organización", async ({ page }) => {
    const { planner, other, otherEventId } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/${otherEventId}/editor`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    await page.goto(`/app/${other.organizationId}/events/${otherEventId}/editor`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });

  test("en móvil alterna entre editar y vista previa", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Solo móvil");
    const { planner, plannerDraftId } = e2eUsers();
    await page.goto(`/app/${planner.organizationId}/events/${plannerDraftId}/editor`);
    await expect(page.getByRole("button", { name: /^Portada/ })).toBeVisible();
    await page.getByRole("button", { name: "Vista previa" }).click();
    await expect(page.locator('iframe[title="Vista previa de la invitación"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /^Portada/ })).toBeHidden();
  });
});
