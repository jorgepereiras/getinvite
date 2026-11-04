# Cuentas y organizaciones

> Estado: **Borrador v0.1 — pendiente de aprobación**
> Funcionalidades: F-01 (registro, sesión, recuperación) y la parte de F-02 sin invitaciones.

## 1. Alcance de la iteración

| Incluido | Fuera de esta iteración (motivo) |
|---|---|
| Registro con nombre de organización opcional, confirmación de correo, reenvío del enlace | Invitaciones de colaboradores (F-02): forman parte del MVP, pero dependen del proveedor de correo (AP-02, no configurado) y del flujo de aceptación. Iteración propia |
| Inicio y cierre de sesión | Gestión de roles y expulsión de miembros (va con las invitaciones) |
| Recuperación de contraseña y cambio desde la cuenta | Eliminación de cuenta (bloqueada por la regla del último owner; requiere flujo de transferencia) |
| Perfil (nombre) | Inicio de sesión social (S-18) |
| Organización inicial, cambio de organización, renombrar (owner), lista de miembros (lectura) | Organizaciones adicionales (DB-03) |
| Protección de rutas, redirección según sesión, estados de carga/vacío/error | |

### Conciliación RN-02 ↔ "el usuario crea su organización"
- La organización se crea **en el registro** (RN-02): el formulario pide su nombre (opcional; si se omite: "Organización de {nombre}"). El trigger `handle_new_user` lo aplica.
- Si un usuario autenticado **no tiene ninguna organización** (caso excepcional), el panel lo envía a `/app/onboarding`, donde puede crear su organización inicial con la RPC `create_initial_organization`. Esta RPC rechaza la creación si ya pertenece a una (`ORGANIZATION_EXISTS`).
- Sin organización válida no hay acceso al panel: `/app` → onboarding; `/app/{id}` ajeno o inválido → 404.

## 2. Rutas

| Ruta | Tipo | Acceso |
|---|---|---|
| `/login`, `/signup`, `/forgot-password` | Páginas | Solo sin sesión (con sesión, el proxy redirige a `/app`) |
| `/verify-email` | Página | Pública |
| `/reset-password` | Página | Requiere la sesión de recuperación creada por el enlace |
| `/auth/confirm` | Route Handler GET | Público (procesa enlaces de correo) |
| `/auth/signout` | Route Handler **POST** | Sesión (mismo origen) |
| `/app` | Página | Sesión → redirige a la última organización o a onboarding |
| `/app/onboarding` | Página | Sesión **sin** organización |
| `/app/account` | Página | Sesión |
| `/app/{orgId}` | Página (Mis eventos, estado vacío) | Miembro de la organización |
| `/app/{orgId}/settings` | Página (Organización) | Miembro; edición solo owner |

## 3. Flujos

### 3.1 Registro y confirmación
```mermaid
sequenceDiagram
  actor U as Usuario
  participant A as Next (signUp action)
  participant S as Supabase Auth
  participant DB as PostgreSQL
  U->>A: nombre, correo, contraseña, organización?, términos
  A->>A: zod (servidor)
  A->>S: signUp(email, password, data{full_name, organization_name}, emailRedirectTo=/auth/confirm?next=/app)
  S->>DB: insert auth.users → trigger handle_new_user
  DB->>DB: organizations + profiles + organization_members(owner)
  S-->>U: correo de confirmación
  A-->>U: /verify-email (mensaje idéntico exista o no la cuenta)
  U->>A: GET /auth/confirm?token_hash&type=signup (o ?code=)
  A->>S: verifyOtp / exchangeCodeForSession → cookies de sesión
  A-->>U: 302 /app → /app/{orgId}
```
- "Correo ya registrado" no se revela (misma pantalla).
- Enlace inválido o expirado → `/login?link=invalid` con aviso.

### 3.2 Inicio de sesión
1. `signIn` valida con zod; `next` se sanea con `safeNextPath` (solo `/app…` o `/reset-password`).
2. `signInWithPassword`. Errores: credenciales → "Correo o contraseña incorrectos." (genérico); correo sin confirmar → `/verify-email?sent=unconfirmed`; límite → "espera unos minutos".
3. Éxito → `next` (por defecto `/app`).

### 3.3 Recuperación de contraseña
`/forgot-password` → `resetPasswordForEmail` (respuesta genérica) → correo → `/auth/confirm?type=recovery` → `/reset-password` → `updatePassword` (requiere la sesión de recuperación) → `/app?password=updated` (aviso de éxito).
Desde **Mi cuenta**, "Enviar enlace para cambiar contraseña" usa el mismo flujo con el correo del usuario de la sesión.

### 3.4 Cierre de sesión
Formulario `POST /auth/signout` (funciona sin JavaScript; un enlace GET de terceros no puede cerrar la sesión) → `signOut({ scope: "local" })` → `303 /login?signedOut=1`.

### 3.5 Entrada al panel y protección
```
Petición → proxy.ts (refresca sesión con getClaims)
  /app/** sin sesión        → 307 /login?next=<ruta>
  /login|/signup|/forgot… con sesión (GET) → 307 /app
Página /app/{orgId} (dentro de <Suspense>)
  requireOrganizationAccess(orgId):
    requireUser()            → sin sesión: redirect /login?next=…
    orgId ∉ UUID             → 404
    sin membresía (consulta con el JWT del usuario, RLS) → 404
```
El layout y **cada** página y acción vuelven a verificar (el layout no es barrera de seguridad, ADR-002). Responder 404 —y no 403— evita revelar que la organización existe.

## 4. Modelo de permisos implementado

| Acción | owner | editor | viewer | Verificación en servidor | Garantía en base |
|---|:-:|:-:|:-:|---|---|
| Ver organización, miembros, panel | ✅ | ✅ | ✅ | `requireOrganizationAccess` | RLS `is_org_member` |
| Renombrar organización | ✅ | ❌ | ❌ | `getOrganizationAccess` + `hasRole(['owner'])` | RLS `has_org_role(owner)` + privilegio de columna `name` |
| Editar su perfil (nombre) | ✅ | ✅ | ✅ | id desde el JWT | RLS `id = auth.uid()` + privilegio de columna |
| Cambiar su correo en `profiles` | ❌ | ❌ | ❌ | — | Sin privilegio de columna |
| Crear organización inicial | Solo sin organizaciones | | | `listMyOrganizations` vacío | RPC `create_initial_organization` |
| Cambiar organización activa | Solo a una propia | | | `getOrganizationAccess` | RLS `profiles_update` (`is_org_member(last_organization_id)`) |

**No confiar en el navegador:** el `organizationId` de la URL o del formulario se valida como UUID y se contrasta con la membresía real; el id del usuario siempre sale del JWT (`getClaims`), nunca de un campo enviado.

## 5. Implementación

| Capa | Archivos |
|---|---|
| Sesión y rutas | `src/lib/auth/session.ts` (`getSessionUser`, `requireUser`), `src/lib/auth/redirects.ts` (`ROUTES`, `safeNextPath`) |
| Errores | `src/lib/errors/action-result.ts`, `app-error.ts`, `to-action-error.ts` (Auth, zod, PostgREST, códigos SQL → mensajes en español) |
| Autenticación | `src/features/auth/{schemas,actions}.ts`, `components/*` |
| Organizaciones | `src/features/organizations/{schemas,actions}.ts`, `data/queries.ts`, `components/*` |
| Cuenta | `src/features/account/{schemas,data,actions}.ts`, `components/profile-form.tsx` |
| Shell del panel | `src/components/app-shell/*` (barra lateral ≥ 1024 px; menú `<details>` en móvil que se cierra al navegar) |
| Formularios | `useFormAction` (conserva lo escrito tras errores; nunca contraseñas), `FormStatus` (mensaje con foco), `PasswordInput` (mostrar/ocultar) |
| Base de datos | Migración `20261103170008_accounts.sql` |

Nota técnica: `createSupabaseServerClient` llama a `connection()` porque supabase-js consulta la hora al validar tokens y Next 16 con `cacheComponents` no lo permite durante el prerender.

## 6. Pruebas

| Tipo | Comando | Cobertura |
|---|---|---|
| Unitarias (Vitest) | `npm test` | 49: `safeNextPath` (redirecciones abiertas), esquemas de registro/inicio/contraseña, mapeo de errores, validación de variables, ids de organización |
| Integración (Vitest + Supabase dev) | `npm run test:integration` | 24: autenticación real (credenciales, correo inexistente con el mismo error, cuenta sin confirmar, `getClaims`, cierre de sesión); aislamiento A/B (lectura, renombrado, miembros, perfiles, auto-inserción de membresía, `last_organization_id` ajeno); roles (editor no renombra ni se asciende; owner sí; último owner); perfil (nombre sí, correo no, perfil ajeno no); organización inicial; `anon` sin acceso |
| E2E (Playwright, escritorio + móvil) | `npm run test:e2e` | 9 escenarios × 2: protección de rutas, validación y conservación de valores, credenciales incorrectas, flujo completo (entrar → organización → cerrar sesión), retorno a la ruta solicitada, organización ajena y id inválido → 404, validación del registro |
| SQL (local, PGlite) | herramienta temporal | 57 comprobaciones de migraciones 0001–0008 |

Las pruebas de integración y E2E crean usuarios confirmados con la API administrativa (sin enviar correos) y los **eliminan al terminar**; solo se ejecutan si `INTEGRATION_ALLOWED_PROJECT_REF` coincide con el proyecto de la URL (protección contra ejecutar en producción).

## 7. Configuración pendiente en Supabase (panel)

Para que los enlaces de correo funcionen en **cualquier dispositivo** (no solo en el navegador donde se pidió), las plantillas deben usar `token_hash`:

| Plantilla (Authentication → Emails) | Enlace |
|---|---|
| Confirm signup | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app` |
| Reset password | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` |

Con las plantillas por defecto también funciona (flujo `code`), pero solo si el enlace se abre en el mismo navegador donde se hizo el registro o la solicitud.
