import { expect, type Page, test } from "@playwright/test";
import { readUsers } from "./fixtures";

// Se leen en tiempo de ejecución: global-setup los crea antes de las pruebas.
function e2eUsers() {
  const users = readUsers();
  if (!users) throw new Error("Usuarios E2E no disponibles: ¿falló global-setup?");
  return users;
}

async function signIn(page: Page, email: string, password: string, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

/** Enlaces/botones duplicados entre la barra lateral y el menú móvil: usar el visible. */
function visible(locator: ReturnType<Page["getByRole"]>) {
  return locator.filter({ visible: true }).first();
}

async function openMenuIfMobile(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  const menu = page.locator("header details");
  if ((await menu.getAttribute("open")) === null) await page.locator("header summary").click();
}

test.describe("protección de rutas", () => {
  test("un visitante que entra a /app va a /login con la ruta de retorno", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Qué gusto verte de nuevo");
  });

  test("también protege rutas profundas del panel", async ({ page }) => {
    const { owner } = e2eUsers();
    await page.goto(`/app/${owner.organizationId}/settings`);
    await expect(page).toHaveURL(/\/login\?next=/);
  });
});

test.describe("inicio de sesión", () => {
  test("valida en servidor y conserva el correo escrito", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill("no-es-correo");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Escribe un correo electrónico válido.")).toBeVisible();
    await expect(page.getByText("Escribe tu contraseña.")).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toHaveValue("no-es-correo");
  });

  test("credenciales incorrectas muestran un mensaje genérico", async ({ page }) => {
    const { owner } = e2eUsers();
    await signIn(page, owner.email, "incorrecta-123");
    // (Next tiene su propio anunciador con role="alert": se busca por texto.)
    await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("con credenciales válidas entra a su organización y puede cerrar sesión", async ({ page, isMobile }) => {
    const { owner } = e2eUsers();
    await signIn(page, owner.email, owner.password);
    await expect(page).toHaveURL(new RegExp(`/app/${owner.organizationId}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hola, Prueba");
    await expect(page.getByText("Tu primera celebración empieza aquí")).toBeVisible();

    // Con sesión, /login redirige al panel (la última redirección es por streaming:
    // en desarrollo la primera compilación puede tardar más de 5 s).
    await page.goto("/login");
    await expect(page).toHaveURL(new RegExp(`/app/${owner.organizationId}`), { timeout: 20_000 });

    // Organización: el owner puede editar el nombre
    await openMenuIfMobile(page, isMobile);
    await visible(page.getByRole("link", { name: "Organización" })).click();
    await expect(page.getByRole("heading", { name: "Organización", level: 1 })).toBeVisible();
    await expect(page.getByLabel("Nombre de la organización")).toBeVisible();
    await expect(page.getByText("(tú)")).toBeVisible();

    // Cerrar sesión
    await openMenuIfMobile(page, isMobile);
    await visible(page.getByRole("button", { name: "Cerrar sesión" })).click();
    await expect(page).toHaveURL(/\/login\?signedOut=1/);
    await expect(page.getByText("Cerraste sesión correctamente.")).toBeVisible();

    await page.goto("/app");
    await expect(page).toHaveURL(/\/login/);
  });

  test("vuelve a la ruta solicitada tras iniciar sesión", async ({ page }) => {
    const { owner } = e2eUsers();
    await page.goto(`/app/${owner.organizationId}/settings`);
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel("Correo electrónico").fill(owner.email);
    await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill(owner.password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(new RegExp(`/app/${owner.organizationId}/settings$`));
  });
});

test.describe("aislamiento", () => {
  test("no puede abrir una organización ajena (404, sin revelar su existencia)", async ({ page }) => {
    const { owner, other } = e2eUsers();
    await signIn(page, owner.email, owner.password);
    await expect(page).toHaveURL(new RegExp(`/app/${owner.organizationId}`));
    await page.goto(`/app/${other.organizationId}`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
    await page.goto(`/app/${other.organizationId}/settings`);
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });

  test("un id de organización malformado responde 404", async ({ page }) => {
    const { owner } = e2eUsers();
    await signIn(page, owner.email, owner.password);
    await expect(page).toHaveURL(new RegExp(`/app/${owner.organizationId}`));
    await page.goto("/app/no-es-un-uuid");
    await expect(page.getByText("No encontramos esta página")).toBeVisible();
  });
});

test.describe("registro", () => {
  test("muestra errores de validación sin crear la cuenta", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Tu nombre").fill("A");
    await page.getByLabel("Correo electrónico").fill("mal");
    await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill("corta");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Escribe al menos 2 caracteres.").first()).toBeVisible();
    await expect(page.getByText("Escribe un correo electrónico válido.")).toBeVisible();
    await expect(page.getByText("Debes aceptar los términos y el aviso de privacidad.")).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });
});
