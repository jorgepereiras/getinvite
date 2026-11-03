# Arquitectura general

> Estado: **Aprobado v1.0 — 2026-11-03**
> Base: especificación funcional aprobada v1.0 (`docs/product/`).
> Versiones verificadas en el repositorio: Next.js 16.4.5 (App Router, `cacheComponents: true`, `partialPrefetching: true`), React 19.3, Tailwind CSS 4, TypeScript 5 (strict), Node 24.

## 1. Vista de alto nivel

```
┌──────────── Navegador ────────────┐      ┌──────────── Next.js (Node) ─────────────┐      ┌──────── Supabase Free ────────┐
│                                   │      │                                         │      │                               │
│  Panel  /app/**  /operator/**     │─────▶│ proxy.ts: refresca sesión, redirección  │      │  Auth (correo + contraseña)   │
│                                   │      │           optimista (no autoriza)       │      │                               │
│                                   │      │ Server Components / Server Actions /    │ JWT  │  PostgreSQL                   │
│                                   │      │ Route Handlers → DAL (server-only)      │─────▶│   · RLS en todas las tablas   │
│                                   │      │   cliente con cookies del usuario       │usuario│  · funciones SQL (RPC)       │
│                                   │      │                                         │      │                               │
│  Invitación  /e/[slug] /i/[token] │─────▶│ Renderizador de invitaciones (RSC)      │secret│  RPC públicas (solo           │
│   islas: RSVP, cuenta regresiva   │      │   DAL public-invitation → public-rpc.ts │─────▶│   service_role)               │
│                                   │      │                                         │      │                               │
│  Subida de imágenes (canvas→WebP) │──────┼─────────── directo con JWT ─────────────┼─────▶│  Storage: bucket event-media  │
└───────────────────────────────────┘      └─────────────────────────────────────────┘      └───────────────────────────────┘
```

Monolito modular en **una sola aplicación Next.js** con dos superficies claramente separadas:

| Superficie | Rutas | Usuario | Acceso a datos | Prioridad |
|---|---|---|---|---|
| **Panel administrativo** | `/app/**`, `/operator/**`, `(auth)` | Organizador u operador autenticado | Cliente Supabase con **JWT del usuario** → RLS aplica siempre | Productividad, seguridad |
| **Invitación pública** | `/e/[slug]`, `/i/[token]` | Invitado anónimo | Solo **funciones RPC públicas acotadas** invocadas desde el servidor | Velocidad, privacidad |

No hay backend separado: Server Components, Server Actions y Route Handlers forman la capa de servidor (patrón *Backend for Frontend*). PostgreSQL es la **fuente de verdad de las invariantes** (RLS, restricciones, funciones transaccionales).

## 2. Capas

| Capa | Responsabilidad | Ubicación |
|---|---|---|
| **Rutas (UI)** | Páginas, layouts, `loading`/`error`/`not-found`; componen componentes de features. Sin lógica de negocio. | `src/app/` |
| **Componentes de feature** | UI específica de una funcionalidad (Server por defecto; Client solo con interacción). | `src/features/<feature>/components/` |
| **Acciones** | Server Actions: autenticación → validación → DAL → revalidación → `ActionResult`. | `src/features/<feature>/actions.ts` |
| **Esquemas** | Esquemas zod compartidos cliente/servidor; tipos derivados con `z.infer`. | `src/features/<feature>/schemas.ts` |
| **Acceso a datos (DAL)** | Única puerta a Supabase. Verifica sesión y rol, consulta, mapea a DTO acotado. `import 'server-only'`. | `src/features/<feature>/data/` |
| **Dominio puro** | Reglas sin I/O (cálculo de estado de grupo, estadísticas, plantilla de WhatsApp, cuenta regresiva). 100 % testeable con Vitest. | `src/features/<feature>/domain/` |
| **Plataforma** | Clientes Supabase, env, errores, auth, rate limit, utilidades. | `src/lib/` |
| **Plantillas** | Catálogo de plantillas y renderizador de secciones. | `src/templates/` |
| **Base de datos** | Migraciones SQL, políticas RLS, funciones, semillas, tipos generados. | `supabase/` |

Regla de dependencias: `app → features → lib`; `templates → features/invitation/domain + lib`; **nunca** `lib → features` ni una feature importando la carpeta `data/` de otra feature (se comunican por su API pública `index.ts` cuando sea necesario).

## 3. Server Components y Client Components

**Por defecto, Server Components.** Se usa `'use client'` únicamente en:

| Client Component | Motivo |
|---|---|
| Formularios con estado (`useActionState`), editor de invitación, reordenamiento de secciones | Interacción y estado local |
| Formulario RSVP de la invitación | Interacción del invitado |
| Cuenta regresiva | Reloj en el navegador |
| Subida de imágenes (redimensionado en canvas + progreso) | APIs del navegador |
| Botones copiar enlace / WhatsApp / registro de apertura | `navigator.clipboard`, `window.open`, `useEffect` |
| Lightbox de galería (opcional) | Interacción |

Reglas:
- Los Client Components reciben **DTOs serializables y mínimos**, nunca filas crudas de la base de datos.
- Los Client Components se ubican lo más abajo posible del árbol (islas).
- Con `cacheComponents`, toda lectura de `cookies()`/sesión ocurre **dentro de un `<Suspense>`**; los layouts no hacen `await` de la sesión en su nivel superior (guía *Authentication with Cache Components*).

## 4. Server Actions y Route Handlers

| Usar | Cuándo | Ejemplos |
|---|---|---|
| **Server Action** | Mutaciones disparadas desde la UI propia | Crear evento, guardar invitación, CRUD de grupos, importar CSV, enviar RSVP, aprobar RSVP abierto, marcar enviado, registrar apertura, habilitar evento (operador) |
| **Route Handler** | Respuestas no-HTML, descargas, callbacks externos, GET cacheables | `GET /auth/confirm` (verificación de correo/recuperación), QR PNG, exportación CSV, plantilla CSV |

Toda Server Action se trata como **endpoint público** (lo es: POST a la ruta). Cada una:
1. Obtiene el usuario desde la sesión (nunca del cliente) o valida el token público.
2. Valida la entrada con zod (`safeParse`).
3. Autoriza (rol en la organización) en el DAL **y** RLS lo refuerza en la base.
4. Ejecuta la mutación (idealmente una sola llamada; varias escrituras relacionadas → función SQL transaccional).
5. Revalida (`updateTag` / `revalidatePath` / `refresh`).
6. Devuelve `ActionResult<T>` (ver `decisions.md` ADR-010).

## 5. Acceso a Supabase

Tres clientes, cada uno en su propio módulo (detalle en `security-model.md` §4):

| Cliente | Clave | Dónde | Uso |
|---|---|---|---|
| `createServerClient` (sesión) | Publishable + cookies del usuario | Server Components, Actions, Route Handlers, `proxy.ts` | Todo el panel. RLS con el JWT del usuario. |
| `createBrowserClient` (sesión) | Publishable | Client Components | **Solo** subida directa de imágenes a Storage y escucha de cambios de sesión. Nada de consultas de negocio desde el navegador. |
| Cliente público de servidor | **Secret key** | Solo `src/lib/supabase/public-rpc.ts` (`server-only`) | **Únicamente** invocar las funciones RPC públicas de invitación (lectura por slug/token, RSVP, RSVP abierto, apertura). Prohibido usarlo para `from('tabla')`. |

## 6. Autenticación

- Supabase Auth con correo y contraseña (S-18), sesión en **cookies** gestionadas por `@supabase/ssr` (`getAll`/`setAll`).
- `src/proxy.ts` (Next 16: *Proxy* reemplaza a *Middleware*) refresca el token y escribe cookies actualizadas; hace **redirección optimista** de `/app/**` y `/operator/**` a `/login` si no hay sesión. No es la barrera de seguridad.
- La barrera real: `requireUser()` / `requireOrgRole()` en el DAL (validan el JWT con `supabase.auth.getClaims()`) + RLS.
- Verificación de correo y recuperación de contraseña: enlaces con `token_hash` → Route Handler `/auth/confirm` → `verifyOtp` → redirección.

## 7. Multi-tenancy

- Tenant = **organización**. Todo recurso de negocio cuelga de `organization_id` (eventos) o de `event_id` (resto de entidades del evento).
- La organización activa se expresa en la **URL**: `/app/[orgId]/...`. No hay "organización activa" en cookie que pueda quedar desincronizada.
- Membresía y rol se resuelven en base de datos con funciones auxiliares (`is_org_member`, `has_org_role`, `can_access_event`) usadas por las políticas RLS y por el DAL.
- Detalle en `security-model.md`.

## 8. Invitación pública y renderizador

- `/e/[slug]` (genérico) y `/i/[token]` (personalizado) comparten el **renderizador**: `InvitationRenderer` recibe `{ template, theme, sections[], context }` y, para cada sección visible y en orden, resuelve el componente de sección de la plantilla.
- Plantillas = **código versionado** (`src/templates/<id>/`), con `manifest` tipado: tipos de evento compatibles, tema por defecto, fuentes, componentes por sección (con *fallback* a los componentes base).
- La configuración del evento es **JSON estructurado validado por zod** (versión de esquema incluida). Nunca HTML.
- Detalle en `data-flow.md` §4.

## 9. Imágenes

- Bucket `event-media` en Supabase Storage, ruta `org/{orgId}/event/{eventId}/{uuid}-{w}.webp`.
- Redimensionado y conversión a WebP **en el navegador** (canvas, sin dependencias) en 2 variantes (1600 px y 800 px) → subida directa a Storage con el JWT del usuario (evita el límite de 1 MB del cuerpo de Server Actions y el costo de *Image Transformations*, que no está en el plan Free).
- Server Action `registerImage` verifica existencia, tamaño, firma de bytes (magic bytes) y cuota (60 MB/evento) antes de registrar; si falla, elimina el objeto.
- Detalle en `data-flow.md` §5.

## 10. Enlaces y QR

- Token del grupo: 18 bytes aleatorios (144 bits) generados **en PostgreSQL** (`gen_random_bytes`) codificados en base64url (24 caracteres). Generarlo en la base garantiza que la importación CSV y el alta manual usen el mismo mecanismo.
- URLs absolutas construidas con `NEXT_PUBLIC_SITE_URL`.
- QR generado en servidor (Route Handler autenticado) con la librería `qrcode` → PNG descargable.
- WhatsApp: construcción de URL `https://wa.me/...` pura, sin dependencias.

## 11. Despliegue (resumen)

- La app se mantiene **portable**: `next build` + `next start` (Node), sin APIs propietarias de ningún proveedor.
- Producción: **Hostinger, hosting gestionado de aplicaciones Node.js** (`next build` + `next start`) — ADR-025, con lista de verificación previa y VPS como plan B.
- Supabase Free: proyecto `dev` (desarrollo, en la nube) y proyecto `prod` — ADR-026.

## 12. Documentos

- [Decisiones (ADR) y alternativas descartadas](./decisions.md)
- [Estructura de carpetas](./folder-structure.md)
- [Modelo de seguridad](./security-model.md)
- [Flujos de datos](./data-flow.md)
- [Entornos, variables y despliegue](./environment.md)
