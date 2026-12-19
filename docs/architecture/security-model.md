# Modelo de seguridad

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Este documento define el modelo a nivel de arquitectura. Las políticas SQL concretas se escribirán en `docs/database/` y en las migraciones; la política operativa (contraseñas, retención, respuesta a incidentes) en `docs/security/`.

## 1. Principios

1. **Defensa en profundidad:** UI (oculta) → Proxy (redirección optimista) → Server Action/DAL (autoriza) → **RLS** (garantiza) → restricciones y funciones SQL (invariantes).
2. **Mínimo privilegio:** cada cliente de Supabase tiene el menor poder posible; el rol `anon` no tiene acceso a tablas.
3. **El servidor no confía en el cliente:** identidad desde el JWT validado; IDs del cliente solo como *referencias* que se verifican contra la membresía.
4. **Datos mínimos hacia el navegador:** DTOs explícitos; nunca filas completas.
5. **Secretos solo en el servidor:** módulos con `import 'server-only'`; variables sin prefijo `NEXT_PUBLIC_`.

## 2. Actores, identidades y fronteras de confianza

| Actor | Identidad | Rol Postgres efectivo | Frontera |
|---|---|---|---|
| Organizador (owner/editor/viewer) | JWT de Supabase Auth en cookie | `authenticated` | RLS por membresía y rol |
| Operador de plataforma | JWT + fila en tabla de operadores | `authenticated` | RLS con `is_platform_operator()`, columnas acotadas |
| Representante de grupo | Token del enlace `/i/[token]` | ninguno directo; el servidor llama RPC como `service_role` | La RPC filtra por token y devuelve solo su grupo |
| Visitante público | Ninguna | ninguno directo; RPC vía servidor | La RPC filtra por slug + estado `publicado` |
| Navegador (cualquiera) | Clave *publishable* (pública) | `anon` | **Sin permisos** sobre tablas ni RPC de negocio |

## 3. Matriz de autorización (resumen)

Fuente funcional: RN-04, RN-08, F-03.

| Recurso | owner | editor | viewer | operador | representante (token) | público |
|---|---|---|---|---|---|---|
| Organización: leer | ✅ | ✅ | ✅ | nombre + owner | ❌ | ❌ |
| Organización: editar/eliminar | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Miembros / invitaciones de miembros | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Evento: leer | ✅ | ✅ | ✅ | estado y habilitación | contenido publicado | contenido publicado (sin datos bancarios) |
| Evento: crear/editar/publicar/pausar | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Evento: archivar/eliminar | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Evento: habilitar/deshabilitar | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Imágenes: subir/eliminar | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Imágenes: ver | ✅ | ✅ | ✅ | ❌ | las usadas en la invitación | las usadas en la invitación |
| Grupos/invitados: leer | ✅ | ✅ | ✅ | ❌ | **solo su grupo** | ❌ |
| Grupos/invitados: escribir | ✅ | ✅ | ❌ | ❌ | acompañantes de su grupo (vía RPC) | ❌ |
| Confirmaciones: escribir | ✅ (siempre) | ✅ (siempre) | ❌ | ❌ | su grupo, antes de la fecha límite | ❌ |
| RSVP abierto: enviar | — | — | — | — | — | si está activo y antes de la fecha límite |
| RSVP abierto: aprobar/rechazar | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Estadísticas | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Datos bancarios (Regalos) | ✅ | ✅ | ✅ | ❌ | ✅ (D-06) | ❌ |

## 4. Clientes de Supabase

| Módulo | Clave | Contexto | Restricciones |
|---|---|---|---|
| `lib/supabase/server.ts` | publishable + cookies | Server Components, Actions, Route Handlers | `server-only`. Toda consulta pasa por RLS con el JWT del usuario. |
| `lib/supabase/proxy.ts` | publishable + cookies de la petición | `src/proxy.ts` | Solo refresca sesión y lee claims. |
| `lib/supabase/browser.ts` | publishable | Client Components | **Solo Storage** (subida de imágenes) y eventos de sesión. Las políticas de Storage limitan rutas por organización. |
| `lib/supabase/public-rpc.ts` | **secret** | DAL de `public-invitation` | `server-only`; regla ESLint de import; solo expone funciones tipadas que llaman a las RPC públicas; nunca `.from()`. |

La *secret key* **no** se usa en: panel de organizador, panel de operador, subida de imágenes, importación CSV, estadísticas.

## 5. Row Level Security

### 5.1 Reglas generales
- RLS **activado en todas las tablas** del esquema `public` (y verificación automatizada en pruebas: ninguna tabla sin RLS).
- `REVOKE ALL` a `anon` en tablas y funciones de negocio; `GRANT` explícitos a `authenticated` según necesidad.
- Políticas separadas por operación (`select`, `insert`, `update`, `delete`) — sin `for all` genérico.
- Funciones auxiliares `SECURITY DEFINER`, `STABLE`, con `search_path` fijado (`set search_path = ''`) y nombres calificados por esquema:
  - `is_org_member(org_id)`, `has_org_role(org_id, roles[])`
  - `can_read_event(event_id)`, `can_edit_event(event_id)`, `is_event_owner(event_id)`
  - `is_platform_operator()`
- Las tablas hijas de un evento llevan `event_id` y sus políticas usan `can_read_event`/`can_edit_event` (evita recursión de políticas y simplifica auditoría). Índices en todas las columnas usadas por políticas.
- Las columnas que el usuario no debe alterar (p. ej. `organization_id`, `enabled_at`, `token`) se protegen con políticas `WITH CHECK` y/o *triggers* que rechazan el cambio; la habilitación comercial solo la modifica `is_platform_operator()`.

### 5.2 Funciones públicas (ADR-005)
- `SECURITY DEFINER`, `search_path` vacío, `EXECUTE` **solo** para `service_role`.
- Reciben slug o token; verifican estado `publicado` y habilitación; devuelven un `jsonb` con **campos permitidos explícitamente** (lista blanca).
- `get_invitation_by_token` devuelve además: nombre del grupo, pases, nominales (solo nombre y estado), acompañantes, datos bancarios. Nunca notas internas, teléfono ni etiquetas.
- `submit_rsvp(token, payload)` aplica en una transacción: fecha límite con `now()`, pases ≤ N, nominales pertenecientes al grupo, registro de historial (RN-51, RN-53).
- `submit_open_rsvp(slug, payload)` verifica RSVP abierto activo, fecha límite y máximo de asistentes.
- Errores con códigos propios (p. ej. `RSVP_CLOSED`, `PASSES_EXCEEDED`) que `toActionError()` traduce.

### 5.3 Storage
- Bucket `event-media`: **público para lectura** (las imágenes se muestran en invitaciones públicas; rutas con UUID no adivinables, `anon` no puede listar), `file_size_limit` = 2 MB, `allowed_mime_types` = `image/webp, image/jpeg` (ADR-030).
- Políticas sobre `storage.objects`: `insert` solo con nombre `{uuid}-(1600|800).(webp|jpg)` en la ruta `org/{orgId}/event/{eventId}/` de un evento donde `can_edit_event` es verdadero y con menos de 100 archivos; `delete` con la misma verificación de ruta; sin `update` (inmutables).
- El servidor verifica cada imagen con sus bytes (firma, dimensiones, tamaño) antes de registrarla. La recodificación en el navegador elimina metadatos EXIF (incluida la ubicación GPS).
- Sin archivos privados en el MVP; si se necesitan, bucket privado aparte con URLs firmadas. Detalle: `docs/database/storage.md`.
- Riesgo aceptado: una imagen eliminada de la invitación sigue siendo accesible si alguien conserva su URL hasta que se borra el objeto; al eliminar una imagen se borra el objeto de inmediato.

## 6. Autenticación y sesión

- Supabase Auth: correo + contraseña, confirmación de correo obligatoria (RN-01), recuperación por `token_hash`.
- Cookies gestionadas por `@supabase/ssr` (`HttpOnly` lo decide la librería; `Secure` y `SameSite=Lax` en producción).
- Identidad en servidor con `getClaims()`; nunca `getSession()` para decisiones de seguridad.
- Cierre de sesión por `POST` (Route Handler) para evitar cierres por enlaces GET de terceros.
- Mensajes genéricos en login/registro/recuperación (no revelar existencia de cuentas).
- La política de contraseñas y la protección de contraseñas filtradas se configuran en Supabase (detalle en `docs/security/`).
- **Superadministrador (ADR-032):** MFA TOTP obligatoria; el acceso total solo existe con sesión `aal2` (verificado en la base). `/admin` responde 404 a quien no tiene el rol; sin MFA redirige a `/admin/mfa`. Modo soporte con aviso fijo y bitácora de solo inserción (escrituras por trigger; lecturas de invitados, grupos y cuentas bancarias registradas por el servidor). El rol se asigna con `npm run admin:grant` (clave secreta) y nunca desde la API pública.
- **Alta de clientes (ADR-032, 0018):** el superadmin crea usuarios con la API administrativa de Auth desde `src/lib/supabase/admin.ts` (clave secreta, `server-only`, importable solo desde `src/features/platform-admin` por ESLint). Las contraseñas temporales se generan con `crypto.getRandomValues` (~85 bits), se muestran una sola vez y no se guardan; el cliente debe reemplazarlas al primer inicio de sesión (`must_change_password`). Solo el superadmin crea eventos (RLS).

## 7. Server Actions y Route Handlers

Plantilla obligatoria de cada acción del panel:
```
1. const user = await requireUser()                     // JWT validado
2. const input = schema.safeParse(raw)                   // zod
3. await requireEventRole(input.eventId, ['owner','editor'])  // membresía
4. DAL → Supabase con JWT del usuario (RLS)              // segunda barrera
5. updateTag/revalidatePath
6. return ok(dtoMinimo)  |  return fail(code, message, fieldErrors)
```
- Next 16 protege contra CSRF comparando `Origin` con `Host`; se configura `allowedOrigins` solo si el hosting lo requiere.
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` estable en despliegues con varias instancias.
- Route Handlers `GET` de descargas (QR, CSV) verifican sesión y rol igual que las acciones; no se cachean (`Cache-Control: private, no-store`).
- Acciones destructivas (eliminar evento/organización) requieren confirmación tipeada y rol owner verificado en servidor.

## 8. Superficie pública

| Amenaza | Mitigación |
|---|---|
| Enumeración de tokens | 144 bits de entropía; respuesta genérica idéntica para token inexistente/revocado; rate limit por IP en búsquedas fallidas |
| Filtración del token por `Referer` | `Referrer-Policy: no-referrer` en `/i/*`; enlaces externos con `rel="noopener noreferrer"` |
| Filtración por buscadores | `noindex, nofollow` en `/e/*` e `/i/*` (S-10) + `robots.ts` |
| Spam en RSVP abierto | Desactivado por defecto; honeypot; rate limit por IP (hash) y por evento; respuestas `por_revisar` (no afectan totales); sin captcha en el MVP (AP-03) |
| Manipulación del formulario RSVP (más pases, otros invitados) | `submit_rsvp` valida todo en SQL; los IDs de nominales deben pertenecer al grupo del token |
| XSS vía contenido del organizador | Sin HTML: React escapa texto; URLs validadas (`https://` y dominios permitidos para mapas); sin `dangerouslySetInnerHTML` (regla de lint) |
| Clickjacking | `Content-Security-Policy: frame-ancestors 'none'` (+ `X-Frame-Options: DENY`) |
| Exposición de datos bancarios | Solo en la respuesta de `get_invitation_by_token` (D-06) |
| Vistas previas de WhatsApp | Metadatos OG solo a nivel de evento (título, imagen de portada); nunca nombre del grupo |
| Aperturas falsas | Registro en el servidor al renderizar `/i/{token}` (0019) + límite de visitas por IP; el indicador es orientativo |
| Abuso del RSVP del invitado (0019) | zod + honeypot + límite por enlace e IP (HMAC con `IP_HASH_SECRET`) + reglas en la base; reintentos idempotentes; si el limitador falla se permite (registrado) y la base sigue validando. Detalle: `rsvp.md` |

## 9. Cabeceras de seguridad (configuradas en `next.config.ts` → `headers()`)

> **Estado (2026-12-18):** todas activas salvo HSTS, que espera al dominio definitivo con HTTPS (`docs/security/policies.md` §1).

| Cabecera | Valor propuesto |
|---|---|
| `Content-Security-Policy` | Generada por `src/lib/security/csp.ts`: todo desde `'self'`; fotos y conexiones también desde el proyecto de Supabase; `img-src` admite `data:` (QR de MFA) y `blob:` (vista previa de fotos); `frame-src` solo `'self'`, `www.youtube-nocookie.com` y `player.vimeo.com` (ADR-037); `object-src 'none'`; `frame-ancestors 'none'` (`'self'` en `/preview`) |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` (solo producción) |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` global; `no-referrer` en `/i/*` |
| `Permissions-Policy` | `camera=(self), microphone=(), geolocation=()`; en `/i/*` y `/e/*`, `camera=()` (registro de entrada, ADR-039) |

**Por qué no hay nonces:** según la guía de Next.js, son incompatibles con el prerenderizado parcial (`cacheComponents`), porque el HTML estático existe antes de la petición. Usarlos obligaría a renderizar todo en cada visita. Se acepta `'unsafe-inline'` en `script-src`: la CSP no impide un script en línea inyectado, pero sí que cargue código externo o envíe datos con `fetch` a otro dominio. La defensa principal sigue siendo el escape de React y la regla `react/no-danger`. `'unsafe-eval'` solo existe en desarrollo.

Al integrar un servicio externo (video, Instagram, almacenamiento del álbum) hay que agregar su dominio en `csp.ts`; `e2e/csp.spec.ts` detecta bloqueos.

## 10. Validación y sanitización

- zod en servidor para **toda** entrada (FormData, JSON, parámetros de ruta, CSV fila a fila, configuración de invitación).
- Normalización: `trim`, colapso de espacios, longitud máxima, teléfono a E.164, slug a minúsculas.
- Imágenes: tamaño, *magic bytes* (WebP/JPEG/PNG), cuota por evento (60 MB) y conteo (20 + portada).
- CSV: tamaño (1 MB), filas (1000), codificación UTF-8, columnas esperadas; prevención de inyección de fórmulas en la **exportación** (prefijar `'` a celdas que empiezan con `= + - @`).

## 11. Privacidad de datos

- Datos personales de invitados: nombres, teléfono, restricciones alimentarias, mensajes. Solo visibles para miembros del evento.
- Logs sin tokens, teléfonos, nombres ni cuerpos de formularios; IPs solo como HMAC.
- El operador no accede a invitados (ADR-023).
- Eliminación lógica de eventos desde Administrar (owner, escribiendo el nombre) y purga a 30 días con `npm run events:purge` (S-09). Retención de 12 meses tras el evento: `docs/security/policies.md` §5.

## 12. Pruebas de seguridad previstas

- **RLS:** por cada tabla, pruebas con usuarios de dos organizaciones distintas y con cada rol (lectura, escritura, eliminación cruzadas deben fallar).
- **Prueba de "ninguna tabla sin RLS"** consultando el catálogo.
- **RPC públicas:** token inválido, evento pausado/borrador/archivado, exceso de pases, fecha límite vencida, nominal de otro grupo.
- **Anon:** con la clave publishable, cualquier `select`/`rpc` de negocio debe fallar.
- **E2E:** viewer no puede mutar; editor no ve miembros; enlace regenerado deja de funcionar.

## 13. Riesgos abiertos

| Riesgo | Nota |
|---|---|
| Supabase Free sin copias de seguridad gestionadas descargables | Respaldo manual en `docs/deployment/backups.md`; restauración sin ensayar |
| Pausa del proyecto Free tras inactividad | Afecta producción con poco tráfico; monitorear o pasar a plan de pago al lanzar |
| Dependencia de un proveedor de correo externo | Plan gratuito; dominio verificado (AP-02) |
| Hosting gestionado (Hostinger) | Cabeceras de seguridad desde la app; IP del cliente solo desde una cabecera confiable del proxy de Hostinger, a verificar (ADR-025) |
| La *secret key* en el servidor | Confinada por módulo y lint; rotación en `docs/security/policies.md` §3 |
