import { expect, type Page, test } from "@playwright/test";
import { PLANNER_STATE, readUsers } from "./fixtures";

function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

/** Sin desplazamiento horizontal (responsive). */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("demostraciones de plantillas (datos ficticios)", () => {
  for (const [id, title] of [
    ["romantic", "Ana & Diego"],
    ["elegant", "Valeria & Andrés"],
    ["celebration", "Valentina"],
  ] as const) {
    test(`plantilla ${id}`, async ({ page }) => {
      await page.goto(`/plantillas/${id}`);
      await expect(page.getByRole("note")).toContainText("Ejemplo con datos ficticios");
      await expect(page.locator(`[data-template="${id}"]`)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.getByText("Invitación creada con getinvite")).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }

  test("el catálogo enlaza las tres plantillas", async ({ page }) => {
    await page.goto("/plantillas");
    await expect(page.getByRole("link", { name: /Ver ejemplo/ })).toHaveCount(3);
  });
});

test.describe("invitación pública /e/[slug]", () => {
  test("muestra el evento publicado con su contenido y sin datos internos", async ({ page }) => {
    const { publishedSlug } = e2eUsers();
    await page.goto(`/e/${publishedSlug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lucía & Tomás");
    await expect(page.locator('[data-template="elegant"]')).toBeVisible();
    await expect(page.getByText("Jardín de pruebas")).toBeVisible();
    await expect(page.getByRole("link", { name: "Abrir en Google Maps" })).toHaveAttribute("rel", /noopener/);
    await expect(page.getByText("Ceremonia", { exact: true })).toBeVisible();
    await expect(page.getByText("Interno E2E")).toHaveCount(0); // nombre interno nunca visible
    await expectNoHorizontalScroll(page);
  });

  test("metadatos: Open Graph para WhatsApp y noindex", async ({ page, request }) => {
    const { publishedSlug } = e2eUsers();
    await page.goto(`/e/${publishedSlug}`);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Lucía & Tomás");
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /Nuestra boda/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toMatch(/^http:\/\/localhost:3000\/e\/.+\/opengraph-image/);
    const response = await request.get(image!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
  });

  test("un slug inexistente o un borrador responden 404", async ({ page }) => {
    const { planner } = e2eUsers();
    await page.goto("/e/no-existe-este-evento");
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    await page.goto(`/e/xv-preview-${planner.id.slice(0, 8)}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });

  test("agregar a mi calendario: .ics con datos públicos del evento (UX-04)", async ({ page, request }) => {
    const { planner, publishedSlug } = e2eUsers();
    await page.goto(`/e/${publishedSlug}`);
    const link = page.locator("#seccion-event-details").getByRole("link", { name: "Agregar a mi calendario" });
    await expect(link).toHaveAttribute("href", `/e/${publishedSlug}/calendario.ics`);
    const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
    expect(download.suggestedFilename()).toBe(`${publishedSlug}.ics`);

    const response = await request.get(`/e/${publishedSlug}/calendario.ics`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/calendar");
    expect(response.headers()["x-robots-tag"]).toBe("noindex");
    const ics = (await response.text()).replace(/\r\n /g, "");
    const year = new Date().getFullYear() + 1;
    expect(ics).toContain("SUMMARY:Lucía & Tomás\r\n");
    // 18:00 en Ciudad de México = 00:00 UTC del día siguiente; fin = última actividad (18:00) + 2 h.
    expect(ics).toContain(`DTSTART:${year}0615T000000Z\r\n`);
    expect(ics).toContain(`DTEND:${year}0615T020000Z\r\n`);
    expect(ics).toContain("LOCATION:Jardín de pruebas\\, Calle Ficticia 123\r\n");
    expect(ics).toMatch(new RegExp(`URL:https?://[^\\r]+/e/${publishedSlug}\\r\\n`));
    expect(ics).not.toContain("Interno E2E"); // nombre interno del evento

    expect((await request.get("/e/no-existe-este-evento/calendario.ics")).status()).toBe(404);
    expect((await request.get(`/e/xv-preview-${planner.id.slice(0, 8)}/calendario.ics`)).status()).toBe(404);
  });
});

test.describe("vista previa privada", () => {
  test("sin sesión redirige a iniciar sesión", async ({ page }) => {
    const { planner, plannerDraftId } = e2eUsers();
    await page.goto(`/preview/${planner.organizationId}/${plannerDraftId}`);
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test.describe("con sesión", () => {
    test.use({ storageState: PLANNER_STATE });

    test("el miembro ve su borrador con la plantilla y el aviso de vista previa", async ({ page }) => {
      const { planner, plannerDraftId } = e2eUsers();
      await page.goto(`/preview/${planner.organizationId}/${plannerDraftId}`);
      await expect(page.getByText("así verán tus invitados la invitación cuando la publiques")).toBeVisible();
      await expect(page.locator('[data-template="celebration"]')).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mariana");
      // La vista previa no ofrece el archivo de calendario.
      await expect(page.getByRole("link", { name: "Agregar a mi calendario" })).toHaveCount(0);
      await expectNoHorizontalScroll(page);
    });

    test("no puede previsualizar un evento de otra organización", async ({ page }) => {
      const { planner, other, otherEventId } = e2eUsers();
      await page.goto(`/preview/${planner.organizationId}/${otherEventId}`);
      await expect(page.getByText("No encontramos esta página")).toBeVisible();
      await page.goto(`/preview/${other.organizationId}/${otherEventId}`);
      await expect(page.getByText("No encontramos esta página")).toBeVisible();
    });
  });
});
