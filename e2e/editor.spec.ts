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

/** Guardado automático terminado, con o sin cambios por publicar. */
const saved = (page: Page) => page.getByText(/^(Borrador guardado|Guardado\. Falta publicar)$/);
const openPart = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) }).click();

/** El editor completo (panel + vista previa en paralelo) se prueba en escritorio. */
test.describe.serial("editor de invitaciones", () => {
  test.skip(({ isMobile }) => isMobile, "Flujo completo en escritorio; móvil se prueba aparte");
  let editorUrl = "";

  test("los textos se guardan solos, con vista previa en vivo y deshacer", async ({ page }) => {
    const { planner, editorEventId } = e2eUsers();
    editorUrl = `/app/${planner.organizationId}/events/${editorEventId}/editor`;
    await page.goto(editorUrl);
    await expect(saved(page)).toBeVisible();
    // A pantalla completa: sin el menú ni las pestañas del evento.
    await expect(page.getByRole("link", { name: "Invitados" })).toHaveCount(0);

    await openPart(page, "Portada");
    const original = await page.getByLabel("Nombres").inputValue();
    await page.getByLabel("Nombres").fill("Mariana Ríos");
    await expect(page.getByText("Guardando…")).toBeVisible();
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");
    await expect(saved(page)).toBeVisible();

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(page.getByLabel("Nombres")).toHaveValue(original);
    await expect(page.getByRole("button", { name: "Deshacer" })).toBeDisabled();
    await page.getByLabel("Nombres").fill("Mariana Ríos");
    await expect(saved(page)).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Nombres")).toHaveValue("Mariana Ríos");
  });

  test("una parte incompleta se señala, no impide guardar las demás y bloquea publicar", async ({ page }) => {
    await page.goto(editorUrl);
    await openPart(page, "Familia y padrinos");
    await page.getByRole("button", { name: "+ Agregar personas" }).click();
    await expect(page.getByText("Falta completar un dato").first()).toBeVisible();

    await page.getByRole("button", { name: "Todas las partes" }).click();
    await openPart(page, "Despedida");
    await page.getByLabel("Mensaje final").fill("Nos vemos pronto.");
    await page.waitForTimeout(2500); // guardado automático
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ir a Familia y padrinos" }).click();
    await page.getByRole("button", { name: "Quitar elemento 1" }).click();
    await expect(saved(page)).toBeVisible();

    await page.goto(`${editorUrl}?parte=footer`);
    await expect(page.getByLabel("Mensaje final")).toHaveValue("Nos vemos pronto.");
  });

  test("cambiar el orden, quitar y agregar partes", async ({ page }) => {
    await page.goto(editorUrl);
    const order = async () =>
      preview(page).locator("section[id^='seccion-']").evaluateAll((nodes) => nodes.map((node) => node.id))
        .catch(() => [] as string[]); // el iframe se recarga una vez mientras la página termina de llegar
    await expect.poll(async () => (await order()).indexOf("seccion-countdown")).toBeGreaterThan(-1);
    const before = await order();
    expect(before.indexOf("seccion-event-details")).toBeLessThan(before.indexOf("seccion-countdown"));

    await page.getByRole("button", { name: "Cambiar orden" }).click();
    const up = page.getByRole("button", { name: "Subir Cuenta regresiva" });
    await expect(async () => {
      if ((await up.getAttribute("aria-disabled")) !== "true") await up.click();
      const after = await order();
      expect(after.indexOf("seccion-countdown")).toBeLessThan(after.indexOf("seccion-event-details"));
    }).toPass();
    await page.getByRole("button", { name: "Terminar" }).click();

    await openPart(page, "Cuenta regresiva");
    await page.getByRole("button", { name: "Quitar de la invitación" }).click();
    await expect(preview(page).locator("#seccion-countdown")).toHaveCount(0);
    await page.getByRole("button", { name: "Agregar Cuenta regresiva" }).click();
    await expect(preview(page).locator("#seccion-countdown")).toHaveCount(1);
    await expect(saved(page)).toBeVisible();
  });

  test("tocar una parte de la vista previa abre sus campos", async ({ page }) => {
    await page.goto(editorUrl);
    await preview(page).locator("#seccion-rsvp").click();
    await expect(page.getByRole("heading", { level: 2, name: "Confirmar asistencia" })).toBeVisible();
    await expect(page).toHaveURL(/parte=rsvp/);
    await expect(preview(page).locator("#seccion-rsvp")).toHaveAttribute("data-selected", "");
    await page.goBack();
    await expect(page.getByRole("heading", { level: 2, name: "Contenido" })).toBeVisible();
  });

  test("diseño: estilo, colores y letra del catálogo", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Diseño" }).click();
    await page.getByText("Lila", { exact: true }).click();
    const invitation = preview(page).locator("[data-invitation]");
    await expect(invitation).toHaveAttribute("style", /--inv-accent:\s*#6A3BA6/i);
    await page.getByText("Pop", { exact: true }).click();
    await expect(invitation).toHaveAttribute("style", /--inv-font-display:\s*var\(--font-abril\)/);
    await expect(saved(page)).toBeVisible();

    // Cambiar de estilo conserva los textos y se puede deshacer.
    const styles = page.getByRole("group", { name: "Estilo" });
    const current = await styles.getByRole("radio", { checked: true }).getAttribute("value");
    const look = await invitation.getAttribute("style");
    await styles.locator("label").filter({ has: page.locator("input:not(:checked)") }).first().click();
    await expect(invitation).not.toHaveAttribute("style", look!);
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");
    await expect(saved(page)).toBeVisible();
    await page.reload();
    await expect(page.getByRole("group", { name: "Estilo" }).getByRole("radio", { checked: true })).not.toHaveValue(current!);
    await page.waitForLoadState("networkidle"); // conectado al hidratar
    await styles.locator("label").filter({ has: page.locator(`input[value="${current}"]`) }).click();
    await expect(styles.getByRole("radio", { checked: true })).toHaveValue(current!);
    await expect(saved(page)).toBeVisible();
  });

  test("cambiar la foto de portada (optimizada en el navegador y verificada en el servidor)", async ({ page }) => {
    await page.goto(editorUrl);
    await openPart(page, "Portada");
    await page.locator('input[type="file"]').setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Foto agregada.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("★ Portada")).toBeVisible();
    await expect(preview(page).locator("#portada img")).toHaveAttribute("src", /event-media\/org\/.+-1600\.webp$/);
    await expect(preview(page).locator("#portada img")).toHaveAttribute("srcset", /-800\.webp 800w, .+-1600\.webp 1600w/);
  });

  test("un archivo que no es imagen se rechaza con su mensaje y no se sube", async ({ page }) => {
    await page.goto(editorUrl);
    await openPart(page, "Portada");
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
    await openPart(page, "Portada");
    await page.locator('input[type="file"]').setInputFiles({ name: "iphone.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Foto agregada.")).toBeVisible({ timeout: 30_000 });
    await expect(preview(page).locator("#portada img")).toHaveAttribute("src", /-1600\.jpg$/);
  });

  test("eliminar una foto desde la portada", async ({ page }) => {
    await page.goto(editorUrl);
    await openPart(page, "Portada");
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
    // Bienvenida: sin foto, la ilustración del diseño.
    await page.getByRole("button", { name: "Agregar Bienvenida" }).click();
    await page.getByLabel("Mensaje", { exact: true }).fill("Acompáñanos a celebrar.");
    await expect(saved(page)).toBeVisible();
    const intro = preview(page).locator("#seccion-intro");
    await expect(intro.getByTestId("template-backdrop")).toBeAttached();
    await page.locator('input[type="file"]').setInputFiles({ name: "fondo.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Fotos de la sección actualizadas.")).toBeVisible({ timeout: 30_000 });
    await expect(intro.locator("img")).toHaveAttribute("src", /-800\.webp$/);
    await expect(intro.getByTestId("template-backdrop")).toHaveCount(0);

    // Nuestra historia: dos fotos de una vez, reordenar y quitar.
    await page.getByRole("button", { name: "Todas las partes" }).click();
    await page.getByRole("button", { name: /^Agregar (Nuestra historia|Sobre mí)/ }).click();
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
    await expect(saved(page)).toBeVisible();
  });

  test("secciones nuevas: personas, hospedaje, frase, Instagram y video", async ({ page }) => {
    // Nada externo en la prueba: el reproductor se responde localmente.
    const external: string[] = [];
    await page.route(/youtube|ytimg|vimeo|instagram/, (route) => {
      external.push(route.request().url());
      return route.fulfill({ contentType: "text/html", body: "<p>reproductor</p>" });
    });
    const back = () => page.getByRole("button", { name: "Todas las partes" }).click();
    await page.goto(editorUrl);

    await page.getByRole("button", { name: "Agregar Personas importantes" }).click();
    const people = preview(page).locator("#seccion-important-people");
    for (const name of ["Camila Ficticia", "Renata Ficticia"]) {
      // Con la lista vacía, el formulario ya está abierto.
      if (name.startsWith("Renata")) await page.getByRole("button", { name: "Agregar persona" }).click();
      await page.getByRole("textbox", { name: "Nombre" }).fill(name);
      await page.getByLabel("¿Quién es?").fill("Dama");
      if (name.startsWith("Camila")) {
        await page.locator('input[type="file"]').setInputFiles({ name: "camila.png", mimeType: "image/png", buffer: PNG });
        await expect(page.getByRole("button", { name: "Quitar foto" })).toBeVisible({ timeout: 30_000 });
      }
      await page.getByRole("button", { name: "Guardar persona" }).click();
      await expect(people.getByText(name)).toBeVisible();
    }
    await expect(people.getByRole("img", { name: "Camila Ficticia" })).toHaveAttribute("src", /-800\.webp$/);
    await page.getByRole("button", { name: "Bajar elemento 1" }).click();
    await expect(people.getByRole("listitem").first()).toContainText("Renata");

    await back();
    await page.getByRole("button", { name: "Agregar Hospedaje" }).click();
    await page.getByLabel("Nombre del hotel").fill("Hotel Ficticio");
    await page.getByLabel("Enlace para reservar").fill("http://hotel.example");
    await page.getByRole("button", { name: "Guardar hotel" }).click();
    await expect(page.getByText("Pega un enlace que empiece con https://")).toBeVisible();
    await expect(page.getByLabel("Nombre del hotel")).toHaveValue("Hotel Ficticio");
    await page.getByLabel("Enlace para reservar").fill("https://hotel.example/reservar");
    await page.getByLabel("Código de convenio").fill("BODA27");
    await page.getByRole("button", { name: "Guardar hotel" }).click();
    const lodging = preview(page).locator("#seccion-lodging");
    await expect(lodging.getByText("BODA27")).toBeVisible();
    await expect(lodging.getByRole("link", { name: /Reservar/ })).toHaveAttribute("href", "https://hotel.example/reservar");

    await back();
    await page.getByRole("button", { name: "Agregar Frase" }).click();
    await page.getByLabel("Frase", { exact: true }).fill("Juntos es nuestro lugar favorito.");
    await expect(preview(page).locator("#seccion-quote")).toContainText("Juntos es nuestro lugar favorito.");

    await back();
    await page.getByRole("button", { name: "Agregar Instagram y hashtag" }).click();
    await page.getByLabel("Hashtag").fill("# Boda Ficticia");
    await page.getByLabel("Usuario de Instagram").fill("https://www.instagram.com/Boda.Ficticia/");
    const social = preview(page).locator("#seccion-social");
    await expect(social.getByText("#BodaFicticia")).toBeVisible();
    await expect(social.getByRole("link")).toHaveAttribute("href", "https://www.instagram.com/boda.ficticia/");

    await back();
    await page.getByRole("button", { name: "Agregar Video" }).click();
    await page.getByLabel("Enlace del video").fill("https://example.com/video");
    await expect(page.getByText("Pega el enlace de un video de YouTube o Vimeo.")).toBeVisible();
    await page.getByLabel("Enlace del video").fill("https://youtu.be/dQw4w9WgXcQ?si=abc");
    const video = preview(page).locator("#seccion-video");
    await expect(video.getByRole("button", { name: /Ver video/ })).toBeVisible();
    await expect(saved(page)).toBeVisible();
    expect(external).toEqual([]); // Sin tocar, no se pide nada a terceros.
    // En el editor, tocar abre la parte; el video se prueba en la vista previa completa.
    await page.goto(editorUrl.replace(/^\/app\/([^/]+)\/events\/([^/]+)\/editor$/, "/preview/$1/$2"));
    const player = page.locator("#seccion-video");
    await player.getByRole("button", { name: /Ver video/ }).click();
    await expect(player.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    await expect(player.frameLocator("iframe").getByText("reproductor")).toBeVisible(); // La CSP lo permite.

    // Lugar con tipo y foto.
    await page.goto(`${editorUrl}?parte=location`);
    await page.getByRole("button", { name: /^Editar/ }).first().click();
    await page.getByLabel("¿Qué será aquí?").selectOption("ceremony");
    await page.getByText("Usar una foto de tu evento").click();
    await page.getByRole("button", { name: /^Usar esta foto/ }).first().click();
    await page.getByRole("button", { name: /^Guardar/ }).click();
    const location = preview(page).locator("#seccion-location");
    await expect(location.getByText("Ceremonia", { exact: true })).toBeVisible();
    await expect(location.locator("img")).toHaveCount(1);
  });

  test("al salir guarda lo pendiente; un formulario a medias pide confirmar", async ({ page }) => {
    await page.goto(`${editorUrl}?parte=footer`);
    await page.getByText("Más opciones").click();
    await page.getByLabel("Firma").fill("Con cariño");
    await page.getByRole("link", { name: "Volver al evento" }).click();
    await expect(page).not.toHaveURL(/\/editor/);
    await page.goto(`${editorUrl}?parte=footer`);
    await page.getByText("Más opciones").click();
    await expect(page.getByLabel("Firma")).toHaveValue("Con cariño");

    await page.goto(`${editorUrl}?ajuste=fecha`);
    await page.getByLabel("Hora de inicio").fill("03:33");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("link", { name: "Volver al evento" }).click();
    await expect(page).toHaveURL(/ajuste=fecha/);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("link", { name: "Volver al evento" }).click();
    await expect(page).not.toHaveURL(/\/editor/);
  });

  test("dos personas a la vez: la segunda no borra lo de la primera", async ({ page, context }) => {
    const other = await context.newPage();
    await page.goto(`${editorUrl}?parte=hero`);
    await other.goto(`${editorUrl}?parte=footer`);
    await expect(saved(other)).toBeVisible();
    await page.getByLabel("Frase").fill("La primera persona");
    await expect(page.getByText("Guardando…")).toBeVisible();
    await expect(saved(page)).toBeVisible();

    await other.getByLabel("Mensaje final").fill("La segunda persona");
    await expect(other.getByText("Alguien más cambió esta invitación")).toBeVisible();
    await other.getByRole("button", { name: "Cargar la última versión" }).click();
    await expect(other.getByLabel("Mensaje final")).toHaveValue("Nos vemos pronto.");
    await other.getByLabel("Mensaje final").fill("Ahora sí");
    await expect(other.getByText("Guardando…")).toBeVisible();
    await expect(saved(other)).toBeVisible();
    await other.close();
  });

  test("ajustes: guardar la fecha no choca con el guardado automático", async ({ page }) => {
    await page.goto(`${editorUrl}?ajuste=fecha`);
    await page.getByLabel("Hora de inicio").fill("17:30");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Los datos del evento se guardaron.")).toBeVisible();
    await page.getByRole("button", { name: "Contenido" }).click();
    await openPart(page, "Portada");
    await page.getByLabel("Frase").fill("Después de cambiar la hora");
    await expect(page.getByText("Guardando…")).toBeVisible();
    await expect(saved(page)).toBeVisible();
    await expect(page.getByText("Alguien más cambió esta invitación")).toHaveCount(0);
  });

  test("separación borrador / publicación", async ({ page }) => {
    const { editorSlug } = e2eUsers();
    // Antes de publicar: no disponible públicamente
    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();

    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Sí, publicar" }).click();
    await expect(page.getByText("¡Listo! Tus invitados ya ven la versión publicada.")).toBeVisible({ timeout: 20_000 });

    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");

    // Cambio guardado en el borrador: la invitación pública NO cambia
    await page.goto(editorUrl);
    await openPart(page, "Portada");
    await page.getByLabel("Nombres").fill("Mariana R.");
    await expect(page.getByText("Guardado. Falta publicar")).toBeVisible({ timeout: 20_000 });
    await page.goto(`/e/${editorSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana Ríos");

    // Publicar cambios
    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Publicar cambios" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Sí, publicar" }).click();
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
    await openPart(page, "Confirmar asistencia");
    await page.getByRole("button", { name: "Ver", exact: true }).click();
    await expect(page.locator('iframe[title="Vista previa de la invitación"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Todas las partes" })).toBeHidden();
    // Muestra la parte que se estaba editando; al tocar otra, vuelve a sus campos.
    await expect(preview(page).locator("#seccion-rsvp")).toBeInViewport();
    await preview(page).locator("#seccion-event-details").click();
    await expect(page.getByRole("heading", { level: 2, name: "Fecha y hora" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
