# Decisiones de arquitectura (ADR)

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Formato breve: contexto → decisión → alternativas descartadas → consecuencias.
> Estado de cada ADR: `Propuesta` hasta aprobación; luego `Aceptada`. Todas las ADR de este documento fueron aceptadas el 2026-11-03. Si una decisión cambia, se agrega un ADR nuevo que la reemplace (no se reescribe la historia).

## Índice

| ADR | Tema | Estado |
|---|---|---|
| 001 | Monolito modular Next.js con dos superficies | Aceptada |
| 002 | Proxy solo para sesión; autorización en DAL + RLS | Aceptada |
| 003 | Sesión en cookies con `@supabase/ssr` y validación con `getClaims()` | Aceptada |
| 004 | Acceso a datos con supabase-js y RLS, sin ORM | Aceptada |
| 005 | Superficie pública mediante RPC acotadas ejecutadas desde el servidor | Aceptada |
| 006 | Invitación como JSON estructurado versionado; datos bancarios separados | Aceptada |
| 007 | Plantillas como código versionado | Aceptada |
| 008 | Validación con zod | Aceptada |
| 009 | Formularios con Server Actions + `useActionState` | Aceptada |
| 010 | Manejo centralizado de errores | Aceptada |
| 011 | Imágenes: redimensionado en navegador y subida directa a Storage | Aceptada |
| 012 | Tokens de invitación generados en PostgreSQL | Aceptada |
| 013 | QR con `qrcode` en Route Handler | Aceptada |
| 014 | Importación CSV con `papaparse` en servidor | Aceptada |
| 015 | Rate limiting en PostgreSQL | Aceptada |
| 016 | Sin caché de datos en la invitación pública en el MVP | Aceptada |
| 017 | Zonas horarias resueltas en PostgreSQL + `Intl` | Aceptada |
| 018 | Organización activa en la URL | Aceptada |
| 019 | Registro de aperturas desde el cliente | Aceptada |
| 020 | No usar APIs experimentales de Next.js | Aceptada |
| 021 | UI con Tailwind y componentes propios | Aceptada |
| 022 | Despliegue portable | Aceptada |
| 023 | Operador de plataforma autorizado por RLS | Aceptada |
| 024 | Tipos de base de datos generados | Aceptada |
| 025 | Hosting gestionado de Node.js en Hostinger | Aceptada |
| 026 | Desarrollo contra proyecto Supabase en la nube | Aceptada |
| 027 | Secciones como filas y listas normalizadas (reemplaza parcialmente ADR-006) | Aceptada |
| 028 | Motor de invitaciones: 13 tipos de sección, esquema versionado y renderizador | Propuesta |

---

### ADR-001 · Monolito modular Next.js con dos superficies
- **Contexto:** panel administrativo e invitación pública tienen necesidades distintas (seguridad/productividad vs velocidad/privacidad), pero comparten dominio y equipo pequeño.
- **Decisión:** una sola app Next.js; separación por *route groups*, layouts y módulos (`features/`). Panel en `/app`, invitación en `/e` y `/i`.
- **Descartadas:** (a) dos apps en monorepo — duplica configuración y despliegues sin beneficio en el MVP; (b) backend separado (API REST/Edge Functions) — capa extra innecesaria; Server Actions + RPC cubren el caso.
- **Consecuencias:** un único despliegue; disciplina de imports para no mezclar superficies (reglas ESLint `no-restricted-imports`).

### ADR-002 · Proxy solo para sesión; autorización en DAL + RLS
- **Contexto:** Next 16 renombró Middleware a **Proxy** (`src/proxy.ts`, runtime Node). La documentación indica que Proxy no debe ser la solución de autorización y que los Server Functions deben verificarse a sí mismos (un cambio de `matcher` puede dejarlos sin cobertura).
- **Decisión:** `proxy.ts` (1) refresca la sesión de Supabase y propaga cookies, (2) redirige de forma optimista `/app/**` y `/operator/**` a `/login` sin sesión. La autorización real ocurre en cada función del DAL (`requireUser`, `requireOrgRole`) y en RLS.
- **Descartadas:** autorización solo en Proxy; verificación en layouts (no se re-ejecutan en cada navegación y no protegen Server Actions).
- **Consecuencias:** doble verificación (app + base). Las rutas públicas `/e`, `/i` se excluyen del `matcher` para no pagar el costo del refresco de sesión.

### ADR-003 · Sesión en cookies con `@supabase/ssr` y validación con `getClaims()`
- **Decisión:** `createServerClient` con `cookies.getAll/setAll`; en servidor la identidad se obtiene con `supabase.auth.getClaims()` (valida la firma del JWT). Nunca se confía en `getSession()` en servidor.
- **Descartadas:** tokens en `localStorage` (no disponibles en SSR, más expuestos a XSS); librería de sesiones propia (iron-session) — duplicaría Supabase Auth.
- **Consecuencias:** con `cacheComponents`, las lecturas de sesión van dentro de `<Suspense>`; el *shell* estático del panel se prerenderiza y el contenido autenticado se transmite (*streaming*).
- **Nota:** el proyecto Supabase debe usar las nuevas claves (*publishable* / *secret*) y claves de firma JWT asimétricas para que `getClaims()` valide localmente sin ida y vuelta al servidor de Auth. Se verificará al crear el proyecto.

### ADR-004 · Acceso a datos con supabase-js y RLS, sin ORM
- **Decisión:** todas las consultas del panel usan `@supabase/supabase-js` con el JWT del usuario → PostgREST → RLS. Operaciones multi-tabla atómicas (importación CSV, RSVP, aprobar RSVP abierto) se implementan como **funciones SQL** invocadas por `rpc()`.
- **Descartadas:** Prisma/Drizzle con conexión directa a Postgres — conectan con un rol privilegiado que **ignora RLS**, obligando a replicar la autorización en código; además consumen conexiones del *pooler* (limitadas en Free).
- **Consecuencias:** RLS es la última línea de defensa real; las reglas críticas viven en SQL y se prueban con pruebas de integración.

### ADR-005 · Superficie pública mediante RPC acotadas ejecutadas desde el servidor
- **Contexto:** la invitación pública no tiene usuario autenticado. La clave *publishable* es pública, por lo que cualquier permiso concedido al rol `anon` es invocable directamente desde internet, saltándose la app (y su rate limiting, honeypot y captcha).
- **Decisión:**
  - Las tablas **no tienen políticas para `anon`**.
  - Existen funciones `SECURITY DEFINER` específicas (`get_public_invitation_by_slug`, `get_invitation_by_token`, `submit_rsvp`, `submit_open_rsvp`, `register_invitation_open`; nombres definitivos en `docs/database/`) que devuelven **solo los campos permitidos** y aplican invariantes (fecha límite, pases, estado del evento).
  - `EXECUTE` sobre ellas se concede **solo a `service_role`**; las invoca el servidor Next mediante el cliente `public-rpc.ts` (*secret key*, `server-only`), después de aplicar validación, honeypot y rate limiting con la IP real.
- **Descartadas:** (a) políticas RLS de lectura para `anon` sobre eventos publicados — expone columnas de más y no permite la regla D-06 por enlace; (b) RPC ejecutables por `anon` — permitirían eludir rate limit/captcha.
- **Consecuencias:** la *secret key* existe en el servidor; se confina a **un módulo** con lint que impide importarlo fuera de `src/features/public-invitation/data/`. Esa clave nunca se usa para `from('tabla')`.

### ADR-006 · Invitación como JSON estructurado versionado; datos bancarios separados
> Parcialmente reemplazada por ADR-027.
- **Decisión:** la configuración (tema + secciones) se guarda como `jsonb` con `schemaVersion`, validada por zod en servidor antes de guardar y al leer (con migradores de versión en código). Los **datos bancarios** de la sección Regalos se guardan **fuera** de ese JSON, en un almacenamiento solo accesible por la RPC de enlace personalizado (D-06).
- **Descartadas:** (a) una tabla por sección — 11 tablas con poco beneficio de consulta; (b) HTML/Markdown libre — prohibido (CLAUDE.md, RN-18).
- **Consecuencias:** los esquemas zod son el contrato; la base añade una restricción mínima (`jsonb_typeof = 'object'`, tamaño máximo).

### ADR-007 · Plantillas como código versionado
- **Decisión:** cada plantilla es un módulo en `src/templates/<id>/` con `manifest` tipado y componentes por sección; el evento guarda solo `templateId`.
- **Descartadas:** plantillas almacenadas en la base (HTML/JSX dinámico) — riesgo de inyección y sin revisión de código; constructor visual — fuera del MVP.
- **Consecuencias:** agregar una plantilla requiere despliegue (aceptable en el MVP: S-02, 3 plantillas — UX-02).

### ADR-008 · Validación con zod
- **Decisión:** `zod` v4 para todos los esquemas (formularios, Server Actions, Route Handlers, configuración JSON, variables de entorno). Los mismos esquemas se usan en cliente (UX) y servidor (autoridad).
- **Descartadas:** valibot (menor tamaño pero menos ecosistema/familiaridad), yup, validación manual.
- **Consecuencias:** una dependencia de runtime justificada; los tipos TypeScript se derivan con `z.infer` (sin duplicar tipos).

### ADR-009 · Formularios con Server Actions + `useActionState`
- **Decisión:** formularios nativos `<form action={...}>` + `useActionState` / `useFormStatus` de React 19; mejora progresiva donde aplique.
- **Descartadas:** react-hook-form (dependencia adicional; útil para formularios muy complejos — se reconsiderará solo si el editor lo exige).

### ADR-010 · Manejo centralizado de errores
- **Decisión:**
  - **Errores esperados** (validación, permisos, conflicto, fecha límite vencida, cuota): las Server Actions **devuelven** `ActionResult<T> = { ok: true; data: T } | { ok: false; error: { code: AppErrorCode; message: string; fieldErrors?: Record<string, string[]> } }`.
  - `AppError` (clase con `code`) para lanzar desde el DAL; un único `toActionError()` traduce `AppError`, `ZodError` y errores de PostgREST/Postgres (incluidos códigos propios lanzados por funciones SQL) a `ActionResult`.
  - **Errores no esperados:** se lanzan → `error.tsx` por segmento (panel e invitación con UI diferente), `global-error.tsx`, `not-found.tsx`.
  - **Observabilidad:** `instrumentation.ts` con `onRequestError` para registrar centralmente (logs del proveedor de hosting); nunca se registran tokens, contraseñas ni datos personales.
  - Mensajes al usuario en español y genéricos; detalles solo en logs.
- **Descartadas:** lanzar excepciones para errores esperados (se pierden los errores por campo); Sentry u otro APM en el MVP (servicio externo; reconsiderar al lanzar).

### ADR-011 · Imágenes: redimensionado en navegador y subida directa a Storage
- **Contexto:** Server Actions limitan el cuerpo a 1 MB por defecto; *Image Transformations* de Supabase no está en el plan Free; el optimizador de imágenes de Next en self-hosting consume CPU del servidor.
- **Decisión:** el navegador redimensiona (canvas / `createImageBitmap`) a WebP en 2 variantes (1600 px y 800 px), sube directamente a Storage con el JWT del usuario (políticas de Storage por organización), y luego `registerImage` (Server Action) verifica y registra. Las imágenes se sirven desde la CDN de Storage con `next/image` usando un *loader* propio que elige la variante (sin optimizador del servidor).
- **Descartadas:** subida a través de Server Action/Route Handler (doble tráfico, límite de cuerpo); transformaciones de Supabase (plan de pago); `sharp` en servidor (CPU en serverless, dependencia nativa).
- **Consecuencias:** la validación del navegador es solo UX; el servidor revalida tamaño, tipo real (magic bytes) y cuota, y el bucket limita tamaño y MIME.
- **Actualización (ADR-030):** en lugar de `next/image` con *loader* propio se usa `<img>` con `srcset` de las variantes (mismo efecto, sin componente ni configuración extra). Respaldo JPEG para navegadores sin codificador WebP.

### ADR-012 · Tokens de invitación generados en PostgreSQL
- **Decisión:** `gen_random_bytes(18)` → base64url (24 caracteres, 144 bits). Se guardan en texto plano protegido por RLS (solo miembros de la organización), porque el organizador necesita volver a copiar el enlace. Regenerar = nuevo valor (RN-43).
- **Descartadas:** (a) almacenar solo hash — impediría mostrar de nuevo el enlace; (b) JWT firmado sin estado — no revocable sin lista negra; (c) UUID v4 — 122 bits, aceptable, pero el formato largo empeora el enlace.
- **Consecuencias:** respuestas a tokens inválidos genéricas; `Referrer-Policy: no-referrer` en `/i/*` para que el token no se filtre a Google Maps/Waze/mesas de regalos.

### ADR-013 · QR con `qrcode` en Route Handler
- **Decisión:** dependencia `qrcode` (generación PNG/SVG en Node). Route Handler autenticado `GET` devuelve PNG con `Content-Disposition`.
- **Descartadas:** implementación propia (Reed-Solomon, máscaras: propenso a errores); servicio externo de QR — **enviaría URLs con tokens a terceros**; generación en cliente — añade peso al bundle del panel sin beneficio.

### ADR-014 · Importación CSV con `papaparse` en servidor
- **Decisión:** el archivo (≤ 1 MB, ≤ 1000 filas) llega por Server Action (`experimental.serverActions.bodySizeLimit: '2mb'`, ver ADR-020), se parsea con `papaparse` (detección de delimitador `,`/`;` — Excel en es-MX exporta con `;` —, BOM, comillas), se valida fila por fila con zod y se aplica con **una función SQL transaccional** (todo o nada, RN-40).
- **Descartadas:** parser propio (casos límite de comillas/saltos de línea); soporte `.xlsx` (fuera de alcance; librerías pesadas).

### ADR-015 · Rate limiting en PostgreSQL
- **Decisión:** tabla de contadores por ventana + función `check_rate_limit(key, limit, window)`; la clave usa **hash HMAC de la IP** (`IP_HASH_SECRET`) — no se guardan IPs en claro. Aplicado a: RSVP por token, RSVP abierto, registro de aperturas, intentos sobre tokens inválidos. Auth ya tiene límites propios en Supabase.
- **Descartadas:** Upstash/Redis (servicio externo adicional); memoria del proceso (no funciona con múltiples instancias/serverless).
- **Consecuencias:** escrituras extra en la base (volumen bajo en el MVP); limpieza periódica de filas expiradas.

### ADR-016 · Sin caché de datos en la invitación pública en el MVP
- **Contexto:** con `cacheComponents`, `use cache` + `cacheTag`/`updateTag` permitiría cachear el contenido del evento, pero la caché por defecto es en memoria por instancia; en multi-instancia la invalidación puede no ser inmediata, en conflicto con RN-22 ("cambios visibles al guardar"). Además, los tokens no deben formar parte de claves de caché (se guardan en texto plano).
- **Decisión:** las páginas `/e` y `/i` prerenderizan un *shell* estático (estilos, fuentes, estructura) y transmiten el contenido del evento leído en cada petición (1–2 llamadas RPC). Los recursos pesados (imágenes) ya vienen de CDN.
- **Revisión:** medir LCP en la iteración de rendimiento; si es necesario, cachear **solo** el contenido por `eventId` (nunca por token) con `use cache` + `cacheLife` corto + `updateTag` al guardar.

### ADR-017 · Zonas horarias resueltas en PostgreSQL + `Intl`
- **Decisión:** el formulario envía fecha/hora local + zona IANA; la conversión a `timestamptz` se hace en SQL (`AT TIME ZONE`). La visualización usa `Intl.DateTimeFormat('es-MX', { timeZone })`. El cierre del RSVP se evalúa con `now()` de la base.
- **Descartadas:** date-fns-tz / luxon (dependencias evitables); Temporal (soporte aún no uniforme en navegadores).

### ADR-018 · Organización activa en la URL
- **Decisión:** `/app/[orgId]/...`. El DAL siempre recibe `orgId`/`eventId` explícitos y verifica membresía.
- **Descartadas:** organización activa en cookie (estado oculto, riesgo de operar sobre la organización equivocada con varias pestañas).
- **Consecuencias:** `/app` redirige a la última organización usada (preferencia guardada en el perfil o la primera disponible).

### ADR-019 · Registro de aperturas desde el cliente
- **Decisión:** un pequeño Client Component dispara una Server Action `registerOpen(token)` al montarse (una vez por sesión de navegador). El servidor descarta la apertura si la petición proviene de un miembro autenticado de la organización (RN-71).
- **Descartadas:** registrar durante el render del servidor — los *crawlers* de vista previa de WhatsApp y el *prefetch* contarían como aperturas, y la documentación desaconseja efectos secundarios en render.

### ADR-020 · No usar APIs experimentales de Next.js
- **Decisión:** no activar APIs experimentales como `experimental.authInterrupts` (`forbidden()`/`unauthorized()`); se usan `redirect()`, `notFound()` y `ActionResult`. `cacheComponents` y `partialPrefetching` ya vienen activos en el scaffold.
- **Excepción única:** `experimental.serverActions` (`bodySizeLimit`, y `allowedOrigins` si el hosting lo requiere). Es la ubicación documentada de esa configuración en Next 16.4 (guía *Server Actions*), no una API de comportamiento experimental. Se necesita para la importación CSV de hasta 1 MB (el límite por defecto es 1 MB incluyendo el *multipart*).

### ADR-021 · UI con Tailwind y componentes propios
- **Decisión:** componentes base propios (`src/components/ui/`) con Tailwind 4 y elementos nativos accesibles (`<dialog>`, `<details>`, `<input type="date|time|color">`).
- **Descartadas:** shadcn/ui + Radix en el MVP (varias dependencias; se reconsidera si un componente accesible complejo —p. ej. *combobox*— lo justifica); librerías de *drag & drop* (el reordenamiento de secciones se hace con botones subir/bajar, accesibles por teclado).

### ADR-022 · Despliegue portable
- **Decisión:** sin APIs propietarias de hosting (`@vercel/*`, Edge Config, KV). La app debe funcionar con `next build && next start`. Se define `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` estable para despliegues multi-instancia.
- **Proveedor:** Hostinger (AP-01), ver ADR-025.

### ADR-023 · Operador de plataforma autorizado por RLS
- **Decisión:** tabla de operadores de plataforma (alta solo por SQL/migración manual). Funciones `is_platform_operator()` usadas por políticas acotadas: el operador puede leer organización, owner y evento (estado/habilitación) y modificar **solo** los campos de habilitación. No ve invitados (F-03).
- **Descartadas:** usar la *secret key* en el panel de operador (saltaría RLS y expondría todo).

### ADR-024 · Tipos de base de datos generados
- **Decisión:** `supabase gen types typescript` produce `src/lib/supabase/database.types.ts`; los clientes se tipan con `Database`. Se regenera tras cada migración.
- **Consecuencias:** requiere Supabase CLI (dependencia de desarrollo).

### ADR-025 · Hosting gestionado de aplicaciones Node.js en Hostinger
- **Contexto:** AP-01 = Hostinger y AP-05 = servicio **gestionado** de aplicaciones Node.js (no VPS). Hostinger administra el proceso, el proxy inverso y los certificados; nosotros entregamos la app y configuramos el build, el arranque y las variables.
- **Decisión:**
  - La app se ejecuta de forma estándar: `npm ci` → `npm run build` → `npm run start` (`next start`). Sin `output: 'standalone'` salvo que el servicio lo requiera.
  - Compatibilidad de Node: Next 16 requiere Node ≥ 20.9. `package.json` declara `engines.node` según la versión **más alta disponible en Hostinger**; el código no usa APIs exclusivas de Node 24 aunque se desarrolle con Node 24.
  - Cabeceras de seguridad definidas en la app (`next.config.ts` → `headers()`), porque no controlamos el proxy inverso.
  - `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` fija y obligatoria.
  - Las variables `NEXT_PUBLIC_*` se fijan **en el build**: deben estar configuradas en Hostinger antes de compilar.
  - IP del cliente para rate limiting: se toma de la cabecera que el proxy de Hostinger garantice (a verificar; ver lista). Si no hay una cabecera confiable, el rate limiting por IP se degrada y se refuerzan los límites por evento y por token.
  - Despliegue: por carga de archivos o por integración con Git. **La integración con Git requiere un repositorio remoto, que necesita tu autorización** (CLAUDE.md).
- **Lista de verificación antes de la primera publicación** (se documentará el resultado en `docs/deployment/`):
  1. Versión de Node disponible (≥ 20.9; ideal 24).
  2. Soporte de `next start` con Next 16 (Server Actions, streaming, `cacheComponents`).
  3. Variables de entorno secretas fuera del repositorio y disponibles en build y runtime.
  4. Cabecera confiable con la IP del cliente (`X-Forwarded-For` / `X-Real-IP`) y reenvío de `Host`/`X-Forwarded-Host` (protección CSRF de Server Actions).
  5. Número de instancias (una sola mantiene coherente la caché en memoria; si hay varias, revisar ADR-016).
  6. Memoria disponible para `next build` y en runtime; tiempos máximos de petición (streaming).
  7. Acceso a logs de la aplicación.
  8. HTTPS con dominio propio y redirección HTTP→HTTPS.
- **Plan B:** si la lista falla en un punto bloqueante, migrar a VPS de Hostinger (Node + proxy inverso propio) sin cambios de código, gracias a ADR-022.
- **Descartadas:** VPS como primera opción (más operación); Vercel (Hobby no permite uso comercial); exportación estática (`output: 'export'` no soporta Server Actions ni rutas dinámicas).

### ADR-026 · Desarrollo contra proyecto Supabase en la nube
- **Estado:** la separación en dos proyectos fue reemplazada por ADR-034.
- **Contexto:** AP-04 = proyecto en la nube (Docker no disponible). Supabase Free permite 2 proyectos activos.
- **Decisión:**
  - Proyecto **`invitaciones-dev`** (desarrollo y pruebas) y proyecto **`invitaciones-prod`** (producción). No hay *staging*; las validaciones previas a producción se hacen en `dev`.
  - Las migraciones siguen siendo archivos en `supabase/migrations/` (fuente de verdad) y se aplican a `dev` con `supabase db push` contra el proyecto enlazado. Nunca se cambia el esquema a mano desde el panel.
  - Tipos: `supabase gen types typescript --project-id <dev>`.
  - Pruebas de RLS: pgTAP ejecutado por el CLI contra la base de `dev` (opciones de conexión según la versión del CLI) y/o pruebas de integración con Vitest usando usuarios de prueba de dos organizaciones.
  - Reiniciar la base de `dev` (`db reset` remoto) es destructivo: se explica y se pide aprobación cada vez (CLAUDE.md).
  - Credenciales del CLI (`SUPABASE_ACCESS_TOKEN`, contraseña de la base) solo en el entorno del desarrollador; nunca en el repositorio.
- **Descartadas:** Supabase local con Docker (no instalado; puede adoptarse después sin cambiar la arquitectura).
- **Consecuencias:** las pruebas de integración y E2E comparten base de datos y requieren datos aislados por prueba (organizaciones de prueba) y limpieza; el proyecto `dev` puede pausarse por inactividad.

### ADR-027 · Secciones como filas y listas normalizadas
- **Reemplaza parcialmente:** ADR-006.
- **Decisión:** el tema sigue en `events.theme` (`jsonb`); cada sección es una fila de `event_sections` con `content jsonb` para campos simples; ubicaciones, horarios, mesas de regalos, cuentas bancarias e imágenes son tablas propias (ver `docs/database/schema.md` §3.1).
- **Motivo:** integridad referencial (sin referencias rotas a imágenes o ubicaciones), privacidad por tabla (D-06), restricciones de unicidad de visibilidad y orden, escrituras más pequeñas.
- **Se mantiene de ADR-006:** contenido estructurado validado por zod con versión de esquema; nunca HTML.

### ADR-028 · Motor de invitaciones
- **Contexto:** la iteración del motor pidió 13 tipos de sección (Hero, CoupleOrHost, Intro, Story, Countdown, EventDetails, Schedule, Location, DressCode, Gallery, GiftRegistry, RSVP, Footer), cada uno con id, tipo, orden, visibilidad, configuración y versión de esquema.
- **Decisión:**
  - Enum `section_type` alineado con esos nombres (migración 0011: `cover→hero`, `hosts→couple_or_host`, `date→event_details`, `gifts→gift_registry`; nuevos `intro` y `footer`). El cierre deja de ser fijo y pasa a ser una sección configurable, siempre última y visible.
  - `event_sections.schema_version` por sección. Esquemas zod por tipo con migraciones de versión al leer.
  - Un único constructor SQL del JSON (`private.invitation_payload`) con lista blanca, usado por la RPC pública y por la vista previa: sin lógica duplicada.
  - Validación **por sección**: una configuración inválida omite esa sección y se registra; la invitación nunca se rompe. `SectionBoundary` aísla además los errores de render.
  - Plantillas = código versionado (`version`) con paletas, tipografías y variantes de estilo; el renderizador es común.
  - Demostraciones solo en código, con aviso visible; nunca en Supabase.
- **Descartadas:** un componente por plantilla y tipo (39 componentes, duplicación); configuración global en un único JSON (ya descartada en ADR-027); HTML o Markdown en la configuración.
- **Consecuencias:** el editor (F-06) escribirá con los mismos esquemas. Agregar un tipo requiere una migración del enum y su componente.

### ADR-029 · Editor estructurado con borrador y versión publicada separados
- **Reemplaza:** S-08 (cambios visibles de inmediato) y RN-22.
- **Contexto:** la iteración del editor pidió separar borrador y publicación; se aprobó "versión publicada aparte" (2026-11-04).
- **Decisión:**
  - El borrador sigue en `events.theme` + `event_sections` (+ listas). Se guarda de forma atómica con la RPC `save_invitation_draft` (`SECURITY INVOKER`, RLS aplica) con control optimista por `events.version`.
  - La versión pública es una instantánea JSON en `event_publications`, generada con la misma lista blanca (`private.snapshot_invitation`). `get_public_invitation` solo lee la instantánea: sin instantánea no hay invitación pública.
  - `publish_invitation` publica y toma la instantánea; `get_publication_state` indica si hay cambios sin publicar.
  - Vista previa en vivo: iframe del mismo origen que recibe el borrador por `postMessage` y usa el renderizador común.
  - Imágenes optimizadas en el navegador (WebP 1600/800) y verificadas en el servidor; sin dependencias nuevas (sin `sharp`).
- **Descartadas:** editor libre tipo lienzo (contradice el principio 7); duplicar todas las tablas en versión "publicada" (mucha complejidad); historial de versiones (fuera del MVP).
- **Consecuencias:** los datos privados nunca entran en la instantánea (mismas reglas de lista blanca). Las listas (ubicaciones, programa, regalos) también requieren "Publicar cambios" para verse. Borrar una imagen de un evento ya publicado conserva sus archivos. Ver `invitation-editor.md`.

### ADR-030 · Storage endurecido y respaldo JPEG
- **Contexto:** la iteración de Storage pidió validación MIME real y de extensión, nombres únicos, rutas por organización/evento, límites y estados de carga. Además, Safari (y todo navegador en iOS) no codifica WebP desde `<canvas>`: devuelve PNG, por lo que la subida fallaba en iPhone.
- **Decisión:**
  - Bucket `event-media` solo `image/webp` e `image/jpeg`, 2 MB por archivo (migraciones 0014 y 0015).
  - Política INSERT con nombre exacto `{uuid}-(1600|800).(webp|jpg)`, evento editable y tope de 100 archivos por evento.
  - Validación con bytes reales (firma + dimensiones de cabecera) en navegador y servidor (`src/lib/media/image-file.ts`), sin dependencias.
  - Respaldo JPEG automático cuando el navegador no produce WebP; calidad decreciente hasta 2 MB.
  - Archivos inmutables con caché de 1 año; `srcset` + `fetchpriority` en la portada pública.
  - Huérfanos: RPC `list_orphan_media` (solo `service_role`) + script con simulación por defecto.
- **Descartadas:** codificador WebP en WASM (dependencia y ~300 KB extra solo para Safari); conversión en servidor con `sharp` (CPU del hosting, dependencia nativa); bucket privado con URLs firmadas para la invitación (rompe la caché y consume solicitudes; las fotos son públicas por naturaleza); bucket de recursos de plantillas (las plantillas son código).
- **Consecuencias:** en iOS las fotos se guardan como JPEG (~20–30 % más pesadas). Un usuario autorizado puede subir archivos sin registrar hasta el tope de 100 por evento; la limpieza de huérfanos los elimina.

### ADR-031 · Administración de invitados
- **Contexto:** la iteración de invitados pidió grupo, invitados, invitado principal, acompañantes, restricciones de acceso, estados, CSV, búsqueda, conteos, enlace personalizado, política de duplicados y pruebas de aislamiento y capacidad. Decisiones del usuario (2026-11-05): invitado principal **opcional**; el enlace se genera y copia en esta iteración y la página `/i/[token]` llega con RSVP.
- **Decisión:**
  - `guests.is_primary` (máximo uno por grupo, solo nominales) y RPC `set_primary_guest`.
  - Acompañantes permitidos = pases − invitados registrados (sin columna nueva).
  - Duplicados: bloqueo dentro del grupo en la base (`private.normalize_person_name` + trigger); homónimos entre grupos y nombres de grupo repetidos solo se advierten.
  - Correcciones: edición en sitio y `move_guest` (DEFINER, conserva la respuesta, revalida capacidad y duplicados).
  - `regenerate_group_token` (DEFINER; el token no es escribible por clientes) e `import_guest_groups` (DEFINER para fijar `source = 'csv_import'`, todo o nada).
  - `get_group_invitation(token)` solo `service_role`, con `private.public_event_payload` compartida con `get_public_invitation` (una sola regla de disponibilidad).
  - Lista completa del evento en una consulta y filtrado en el cliente (≤ 1000 pases por evento).
- **Descartadas:** principal obligatorio (decisión del usuario); bloquear homónimos entre grupos (son frecuentes en familias); fusionar grupos del CSV con existentes (riesgo de mezclar familias); búsqueda en servidor con paginación (innecesaria con el tope de 1000).
- **Consecuencias:** el alta de un grupo con invitados son dos inserciones (si la segunda falla se elimina el grupo). Detalle: `guests.md`.

### ADR-032 · Superadministrador de plataforma, planes con vigencia manual y aprovisionamiento
- **Reemplaza:** D-01 (habilitación por evento) y F-03 (operador mínimo); incorpora suscripciones con cobro externo al MVP.
- **Decisión (aprobada 2026-11-05):** superadmin con acceso total vía los auxiliares RLS centrales, MFA TOTP obligatoria (`aal2`), bitácora de auditoría de solo inserción, modo soporte en el panel, panel `/admin`; catálogo de planes editable y suscripciones con vigencia asignadas manualmente; alta de clientes con enlace de invitación copiable (`generateLink`); F-02 completa. SA-01 a SA-06 con la recomendación. Detalle: `platform-admin.md`.
- **Consecuencias:** la política de privacidad debe informar el acceso de soporte; la clave secreta se usa también en un módulo `server-only` de `platform-admin`, restringido por ESLint.
- **Actualización (2026-11-05):**
  - el alta de clientes entrega **usuario y contraseña temporal**, con cambio obligatorio al primer inicio de sesión (en lugar del enlace copiable);
  - **solo el superadmin crea eventos** (los clientes configuran los suyos);
  - la suscripción es **unitaria por evento** (vigencia + referencia de pago + historial sobre `event_enablements`) en lugar de planes por organización.
  - Migración 0018. Detalle: `platform-admin.md` §4–5.

### ADR-033 · Confirmación de asistencia
- **Decisión:** una sola función `private.apply_group_rsvp` (invitado y organizador) con bloqueo del grupo (`FOR UPDATE`) para serializar envíos simultáneos; idempotencia por `client_submission_id` (UUID del formulario, único por grupo); acompañantes reemplazados en cada envío; fecha límite evaluada en la base. El invitado confirma vía Server Action → `submit_group_rsvp` (solo `service_role`); el organizador vía `set_group_rsvp` (sin fecha límite, RN-52). Límite de frecuencia en PostgreSQL con clave HMAC (ADR-015), *fail-open* ante fallas del limitador. Datos bancarios del enlace personal leídos en vivo, solo con la sección de regalos visible (D-06).
- **Descartadas:** bloqueo optimista con versión por grupo (peor experiencia para familias que confirman casi a la vez); captcha (AP-03); guardar acompañantes como diferencias (más complejo y propenso a errores).
- **Consecuencias:** cada envío distinto crea un registro de historial; un reintento idéntico no. Detalle: `rsvp.md`.

### ADR-034 · Un solo proyecto de Supabase para desarrollo y producción
- **Decisión (2026-12-18, del negocio):** producción usa el proyecto actual, "Invitaciones Project". Reemplaza la separación de ADR-026.
- **Consecuencias:**
  - no hay dónde ensayar una migración antes de aplicarla a los datos de clientes, salvo Supabase local con Docker;
  - las pruebas de integración y E2E crean y borran usuarios: desde el primer cliente real no deben ejecutarse contra este proyecto;
  - `npm run dev` y los scripts de `scripts/` actúan sobre datos reales.
- **Mitigación:** retirar `INTEGRATION_ALLOWED_PROJECT_REF` antes del primer cliente y pasar las pruebas a Supabase local; respaldo antes de cada migración. Pasos: `docs/deployment/production.md` §2.
- **Reversible:** separar después exige crear el proyecto nuevo para *desarrollo*, sin mover a los clientes.

### ADR-035 · Fotos por sección
- **Decisión:** tabla `event_section_media (section_id, event_id, media_id, slot, position)` con claves foráneas compuestas, de modo que foto y sección pertenezcan al mismo evento. Dos espacios: `background` y `photos`. Se escribe solo con `set_section_media`, que reemplaza la lista completa en una transacción. Los límites por sección viven en cada plantilla (`registry.ts → sectionMedia`) y los valida la Server Action; la base garantiza pertenencia, permisos y un tope de 10.
- **Sin foto:** Introducción y Cierre muestran una ilustración SVG del estilo, en código y con los colores de la paleta. No ocupa Storage ni requiere licencias.
- **Publicación:** el JSON de una sección incluye `media` solo si tiene fotos. Así los eventos ya publicados no aparecen con "cambios sin publicar".
- **Descartadas:** guardar los ids en `event_sections.content` (sin integridad: una foto borrada dejaría referencias rotas); fotos de archivo (licencias).
- **Consecuencias:** al cambiar a un diseño con menos espacio, las fotos sobrantes se conservan y no se muestran. La portada y la galería no se migran.

### ADR-036 · Editor a pantalla completa, con guardado automático
- **Decisión (2026-12-18, del negocio):** el editor se divide en **Contenido**, **Diseño** y **Ajustes**. El borrador se guarda solo, con "Deshacer" y un único botón "Publicar". Los ajustes del evento se editan ahí; `/settings` ("Administrar") queda solo para archivar y eliminar.
- **Ruta:** la URL no cambia. La página vive en `src/app/(editor)/app/[orgId]/events/[eventId]/editor`, un grupo de rutas que no hereda el menú ni el encabezado. Por eso repite aquí la verificación de acceso (`getEditorData`), el registro de soporte y el aviso de modo soporte.
- **Guardado:** un envío a la vez, 1 s después del último cambio, al cambiar de parte, al salir y antes de publicar. Una parte incompleta conserva su último contenido guardado y no frena a las demás, pero impide publicar. Se mantiene el control de versión: si otra persona cambió el contenido, el guardado se detiene y se avisa; si el cambio fue propio (portada, ajustes), continúa solo.
- **Deshacer:** textos, orden, visibilidad y diseño de la sesión actual. No cubre fotos, listas ni ajustes, que se guardan al momento en sus tablas.
- **Ajustes con botón propio:** la fecha límite y la confirmación abierta se aplican de inmediato, sin publicar; no deben cambiar mientras se escribe.
- **Estilo:** cambiar de plantilla es parte del borrador (`setInvitationTemplate`); los invitados lo ven al publicar.
- **Vista en la URL:** `?parte=`, `?ajuste=` y `?vista=` permiten enlazar a una parte y usar el botón Atrás.
- **Consecuencias:** no hay "Descartar": se deshace paso a paso y, tras recargar, no se puede volver a la versión publicada.

### ADR-037 · Secciones de MP+2: personas, hospedaje, frase, redes y video
- **Decisión (2026-12-18, del negocio):** cinco secciones nuevas, ocultas por defecto. "Personas importantes" es una parte aparte de "Familia y padrinos". Video de YouTube o Vimeo. Instagram es un botón al perfil y un hashtag que se copia. Una sola frase con foto de fondo por invitación. Los lugares ganan tipo (ceremonia, recepción u otro) y una foto.
- **Orden:** el cierre pasa de la posición 12 a la 99 y las demás usan 1–98, para que agregar secciones no obligue a renumerar. La migración 0023 actualiza también las versiones publicadas, así ningún evento aparece con cambios pendientes.
- **Datos:** personas (máx. 9) y hoteles (máx. 5) son tablas propias con RLS. La frase, las redes y el video son configuración de la sección. El JSON de la invitación agrega lo nuevo **solo si existe**, y las personas y los hoteles de una sección oculta no salen en la versión pública.
- **Enlaces:** del video y de Instagram solo se guarda un identificador validado (`src/templates/schema/links.ts`); la app arma la URL. Nunca se usa la dirección tal como se pegó.
- **Privacidad:** no se pide nada a YouTube, Vimeo ni Instagram hasta que el invitado toca. El reproductor usa `youtube-nocookie.com` o Vimeo con `dnt=1`, dentro de un iframe con `sandbox`. Envía solo el dominio como referencia, nunca el enlace personal del invitado. Por eso no hay miniatura del video antes de tocarlo.
- **CSP:** `frame-src` autoriza `'self'` (vista previa del editor), `www.youtube-nocookie.com` y `player.vimeo.com`.
- **Consecuencias:** los videos privados o con reproducción externa desactivada no se pueden ver dentro de la invitación; el editor lo advierte, pero no lo comprueba.

### ADR-038 · Mensajes por WhatsApp: recordatorios y avisos de cambio
- **Decisión (2026-12-18, del negocio):** pestaña "Mensajes" del evento (owner y editor) con tres tipos: invitación, recordatorio y aviso de cambio. El envío sigue siendo manual con `wa.me` (RN-65).
- **A quién le toca:** invitación, grupos sin marcar como enviados. Recordatorio, grupos ya enviados sin respuesta o con respuesta parcial; tras recordarles descansan 3 días. Aviso, grupos ya enviados salvo los que respondieron que nadie asistirá. Las reglas son código puro (`src/features/sharing/domain/messages.ts`).
- **Datos:** dos fechas por grupo (`reminded_at`, `change_notified_at`) y el cambio vigente en el evento. No hay historial de envíos: solo se sabe cuándo se abrió WhatsApp por última vez, sin garantía de entrega.
- **Un aviso a la vez:** empezar uno nuevo mueve `change_notice_at` y todos vuelven a la lista; corregir el texto no. Las fechas las pone la base (`set_change_notice`, `mark_group_message`) para no depender del reloj de cada servidor.
- **Avisos en pantalla:** fecha límite vencida (recordatorio), cambios sin publicar (aviso de cambio) e invitación no publicada o en pausa.
- **Consecuencias:** avisar no cambia la invitación; el organizador edita la fecha o el lugar y publica. Los textos y el cambio son internos y no salen en la invitación pública.

### ADR-039 · Pase digital y registro de entrada
- **Decisión (2026-12-18, del negocio):** el invitado recibe un pase con QR al confirmar y el organizador registra la llegada escaneándolo o buscando por nombre. Solo owner y editor con sesión (MP-05).
- **Token propio:** el QR lleva `guest_groups.pass_token`, distinto del enlace personal, y no es una URL. Leerlo en la puerta no abre la invitación ni los datos bancarios (D-06). Regenerar el enlace del grupo cambia también el pase.
- **Por número de personas:** se registra cuántas entran, no quiénes. Los nombres confirmados se muestran como referencia. Permite llegadas en partes.
- **Avisar antes que bloquear:** un grupo sin confirmar, o con más personas de las confirmadas, se puede registrar con un aviso. El único límite firme son los pases del grupo, y lo aplica la base bloqueando el grupo (`register_check_in`), también con varios escáneres a la vez.
- **Deshacer no borra:** la entrada se marca como anulada, con fecha y autor.
- **Cámara:** `getUserMedia` y `jsqr` (pasa de desarrollo a producción; se carga solo al escanear). `BarcodeDetector` no existe en iOS Safari. La imagen se analiza en el dispositivo y no se envía. `Permissions-Policy` permite la cámara al propio sitio, salvo en `/i` y `/e`: la política se fija al cargar el documento y el panel navega sin recargar.
- **Consecuencias:** necesita conexión y HTTPS. Quien escanea puede editar el evento; un rol limitado y el modo sin conexión quedan para V1.

---

## Evaluación de dependencias

### Se agregarán (cuando la iteración correspondiente lo requiera, no ahora)

| Paquete | Tipo | Justificación | Alternativa sin dependencia |
|---|---|---|---|
| `@supabase/supabase-js` | runtime | Cliente oficial (obligatorio por stack) | — |
| `@supabase/ssr` | runtime | Sesión en cookies para Next (obligatorio por stack) | — |
| `zod` | runtime | Esquemas tipados compartidos (ADR-008) | Validación manual: duplicación y errores |
| `server-only` | runtime | Error de build si un módulo de servidor llega al cliente | Ninguna equivalente |
| `qrcode` (+ `@types/qrcode`) | runtime | Generación QR fiable (ADR-013). **Instalado** en la iteración de distribución (1.5.4) | Implementación propia: arriesgada |
| `jsqr` + `pngjs` (+ `@types/pngjs`) | dev | Solo pruebas: leer el QR generado y verificar que codifica únicamente la URL (RN-63). No llegan al bundle de la app | Comparar parámetros de entrada: no prueba lo que lee una cámara |
| `papaparse` (+ `@types/papaparse`) | runtime | Parseo CSV robusto (ADR-014). **Instalado** en la iteración de invitados (5.7.0 / 5.5.2) | Parser propio: casos límite |
| `supabase` (CLI) | dev | Migraciones, tipos, entorno local, pruebas SQL | — |
| `vitest` | dev | Pruebas unitarias (obligatorio por stack) | — |
| `@playwright/test` | dev | Pruebas E2E (obligatorio por stack) | — |

Versiones consultadas hoy en npm: `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.118.0, `zod` 4.6.7, `qrcode` 1.5.4, `papaparse` 5.7.0. Se fijarán al instalarlas.

### Descartadas explícitamente

Prisma, Drizzle, react-hook-form, shadcn/ui/Radix, date-fns/luxon, libphonenumber-js (se valida E.164 con expresión regular + normalización +52), sharp, Upstash/Redis, Sentry, librerías de drag & drop, SDKs de correo (si se aprueba envío de correo, se usa `fetch` contra la API HTTP del proveedor), `@vercel/*`.

---

## Decisiones de infraestructura (resueltas 2026-11-03)

| ID | Decisión | Consecuencias |
|---|---|---|
| **AP-01** | Hosting de producción en **Hostinger**. | ADR-025. |
| **AP-05** | Servicio **gestionado** de aplicaciones Node.js de Hostinger (no VPS). | ADR-025: lista de verificación previa; plan B = VPS. |
| **AP-02** | Proveedor de correo con plan gratuito (p. ej. Resend) como **SMTP de Supabase Auth** y para **invitaciones de miembros** vía API HTTP (`fetch`, sin SDK). | Requiere dominio propio verificado (SPF/DKIM). Variables `EMAIL_API_KEY`, `EMAIL_FROM`. |
| **AP-03** | Sin captcha en el MVP: honeypot + rate limiting. Turnstile solo si se observa abuso (nuevo ADR). | Sin variables de captcha. |
| **AP-04** | Desarrollo contra un **proyecto Supabase Free en la nube** (sin Docker). | ADR-034: un solo proyecto (antes, ADR-026: dos); sin *staging*. |

No hay decisiones de arquitectura pendientes.
