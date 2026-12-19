# Integración con Supabase

> Estado: **Borrador v0.1 — pendiente de aprobación**
> Fuentes consultadas (2026-11-03): guía oficial *Server-Side Auth for Next.js* de Supabase y README/tipos de `@supabase/ssr` 0.12.7.

## 1. Decisiones verificadas contra la documentación oficial

| Tema | Recomendación oficial vigente | Aplicado |
|---|---|---|
| Paquetes | `@supabase/supabase-js` + `@supabase/ssr` (los `auth-helpers` están obsoletos) | `@supabase/supabase-js` 2.118, `@supabase/ssr` 0.12.7 |
| Clave pública | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (claves *publishable*, no la `anon` heredada) | Sí. La validación acepta una `anon` JWT heredada solo por compatibilidad |
| Verificar identidad en servidor | `getClaims()` (verifica la firma del JWT); nunca confiar en `getSession()` en servidor | Sí |
| Next.js 16 | `proxy.ts` sustituye a `middleware.ts` | `src/proxy.ts` |
| Cookies | Solo `getAll`/`setAll`; `setAll(cookies, headers)` entrega cabeceras anti-caché que deben copiarse a la respuesta | Sí, en `src/lib/supabase/proxy.ts` |
| Server Components | No pueden escribir cookies: `setAll` envuelto en `try/catch`; el proxy refresca la sesión | Sí |

## 2. Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/env.ts` | Lee y valida (zod) `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. **Rechaza** claves secretas (`sb_secret_…`) o JWT `service_role` en variables públicas. Validación perezosa: la app funciona sin Supabase configurado |
| `src/lib/supabase/server.ts` | `createSupabaseServerClient()` — `server-only`, cookies de `next/headers`, un cliente por petición |
| `src/lib/supabase/browser.ts` | `createSupabaseBrowserClient()` — solo clave publishable; uso restringido a Storage y eventos de sesión |
| `src/lib/supabase/proxy.ts` | `updateSession()` — refresca la sesión con `getClaims()`, propaga cookies y cabeceras anti-caché, redirección optimista de `/app` y `/operator` a `/login` |
| `src/proxy.ts` | Proxy de Next 16; excluye estáticos y las invitaciones `/e`, `/i` |
| `src/lib/supabase/health.ts` | `checkSupabaseConnection()` — diagnóstico tipado de conexión (no configurado, clave inválida, proyecto pausado, tiempo de espera, red) |
| `src/lib/supabase/database.types.ts` | Tipos de la base **generados** desde el proyecto `dev` con `npm run db:types` (no editar a mano) |
| `src/app/dev/supabase/` | Página de diagnóstico **solo en desarrollo** (404 en producción): conexión + sesión en servidor y navegador |
| `supabase/config.toml` | Configuración del CLI (entorno local futuro). Ajustado: confirmación de correo obligatoria, contraseña ≥ 8 con letras y dígitos, URLs de `localhost:3000` |
| `supabase/migrations/*.sql` | Esquema aprobado (ver §5) |

La clave secreta (`SUPABASE_SECRET_KEY`) **no se usa todavía**: se incorporará en un módulo `server-only` cuando existan las RPC públicas de invitación (ADR-005).

## 3. Variables de entorno

`.env.local` ya existe (copia de `.env.example`, ignorado por Git) con los valores de Supabase **vacíos**. Completa:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Las demás variables (`SUPABASE_SECRET_KEY`, `IP_HASH_SECRET`, etc.) pueden quedar vacías en esta iteración. Reinicia `npm run dev` después de editar `.env.local`.

## 4. Configuración del proyecto

> **Estado (2026-11-03):** proyecto `qbliozjiavyhysosqetx` ("Invitaciones Project", us-east-1, PostgreSQL 17) creado, `.env.local` completo, CLI con sesión y enlazado, migraciones 0001–0007 aplicadas y tipos generados. Conexión y sesión verificadas en `/dev/supabase` desde **servidor y navegador** (OK). Configuración de Auth del panel (paso 4) realizada por el responsable del proyecto.

Pasos (referencia para nuevos entornos):

1. **Crear el proyecto de desarrollo** en <https://supabase.com/dashboard> (plan Free):
   - Nombre: `invitaciones-dev` (ADR-026). Región cercana a tus usuarios (p. ej. una región de EE. UU. para México).
   - Guarda la **contraseña de la base de datos** en tu gestor de contraseñas (la pedirá el CLI).
2. **Obtener las claves**: *Project Settings → API Keys*. Copia la **Project URL** y la **Publishable key** (`sb_publishable_…`) a `.env.local`. **No copies la Secret key a variables `NEXT_PUBLIC_*`.**
3. **Probar la conexión**: `npm run dev` y abre <http://localhost:3000/dev/supabase>. Debe mostrar *Conexión: OK* y *Sesión: Sin sesión iniciada* tanto en Servidor como en Navegador.
4. **Configurar Auth** (*Authentication → URL Configuration / Providers / Policies*):
   - Site URL: `http://localhost:3000`; Redirect URLs: `http://localhost:3000/auth/confirm`.
   - Email: confirmación obligatoria; longitud mínima de contraseña 8 con letras y dígitos.
   - (Producción y SMTP propio se configuran en `docs/deployment/`, AP-02.)
5. **Iniciar sesión en el CLI y enlazar el proyecto** (desde la raíz del repositorio):
   ```bash
   npx supabase login                        # abre el navegador; guarda tu token de acceso localmente
   npm run db:link -- --project-ref <project-ref>
   ```
6. **Aplicar las migraciones** al proyecto `dev` (ver §5). Este paso modifica la base remota: **avísame antes** para revisarlo juntos.
7. **Generar los tipos**: `npm run db:types` (reemplaza el marcador de `database.types.ts`).

Si prefieres, comparte conmigo solo la **Project URL** y la **Publishable key** (son públicas por diseño) y yo completo `.env.local` y ejecuto la prueba de conexión. La contraseña de la base de datos, el token del CLI y la Secret key **no los compartas en el chat**: ejecútalos tú (puedes usar `! comando` en esta sesión).

## 5. Migraciones

| Archivo | Contenido |
|---|---|
| `20261103170001_base.sql` | Esquema `private`, 11 enums, `generate_token`, `is_valid_clabe`, triggers de auditoría, límite genérico de filas |
| `20261103170002_identity.sql` | `organizations`, `profiles`, `organization_members`, `organization_invitations`, `platform_operators`; auxiliares RLS; alta de usuario (perfil + organización personal + owner); sincronización de correo; regla del último owner |
| `20261103170003_events.sql` | `templates` (+ catálogo `romantic`, `elegant`, `celebration`), `events`, `event_enablements`, `event_sections`, `event_media`, `event_locations`, `event_schedule_items`, `gift_registries`, `gift_bank_accounts`; invariantes del evento (zona horaria, transiciones, requisitos de publicación, slug, owner); secciones por defecto; pausa al deshabilitar |
| `20261103170004_guests.sql` | `guest_groups`, `guests`, `rsvp_responses`, `open_rsvp_submissions`, `rate_limit_buckets`; capacidad de pases; vistas `guest_group_summary` y `event_stats` |
| `20261103170005_rls_and_grants.sql` | Revoca privilegios por defecto de `anon`/`authenticated`; privilegios por columna; RLS en todas las tablas; políticas; RPC `soft_delete_event` |
| `20261103170006_storage.sql` | Bucket `event-media` (público; 5 MB y WebP/JPEG/PNG, ajustado en 0014/0015) y políticas por ruta `org/{org}/event/{event}/…` |
| `20261103170007_fk_indexes.sql` | Índices de 7 claves foráneas usadas en borrados habituales (recomendación del asesor de rendimiento) |
| `20261103170008_accounts.sql` | Nombre de organización en el registro; RPC `create_initial_organization` (ver `accounts.md`) |
| `20261104090001_events_module.sql` | `events.description` (privada); RPC `is_slug_available` (ver `events.md`) |
| `20261104090002_events_starts_at_default.sql` | `DEFAULT` en `events.starts_at` (calculado por trigger) |
| `20261104120001_section_types.sql` | Tipos de sección del motor (renombres + `intro`, `footer`) |
| `20261104120002_invitation_engine.sql` | `schema_version`, 13 secciones, `invitation_payload`, `get_public_invitation` (service_role), `get_invitation_preview` (ver `invitation-engine.md`) |
| `20261104150001_editor_publications.sql` | `event_publications` (instantánea publicada), `snapshot_invitation`, `publish_invitation`, `get_publication_state`, `save_invitation_draft`; `get_public_invitation` lee solo la instantánea (ver `invitation-editor.md`) |
| `20261104180001_storage_hardening.sql` | Bucket solo WebP ≤ 2 MB, nombre de archivo estricto, tope de 100 archivos por evento, RPC `list_orphan_media` (service_role) (ver `docs/database/storage.md`) |
| `20261104180002_storage_jpeg_fallback.sql` | Respaldo JPEG (`.jpg`/`image/jpeg`) para navegadores sin codificador WebP; `enforce_media_limits` acepta ambos formatos (ADR-030) |
| `20261105090001_guests_module.sql` | `guests.is_primary`, duplicados por grupo, `set_primary_guest`, `move_guest`, `regenerate_group_token`, `import_guest_groups`, `get_group_invitation` (service_role), `private.public_event_payload` (ver `guests.md`) |
| `20261105120001_platform_admin.sql` | Superadmin con MFA (`is_platform_admin`), auxiliares RLS ampliados, `platform_audit_log` + trigger de auditoría, RPC `log_platform_access`, `get_my_platform_role`, `admin_overview`, `admin_search_*` (ver `platform-admin.md`) |
| `20261105150001_client_provisioning.sql` | Solo el superadmin crea eventos; `profiles.must_change_password` + `complete_password_change`; suscripción por evento: `event_subscription_history`, `admin_set_event_subscription`, `admin_event_subscriptions` (ver `platform-admin.md` §4–5) |
| `20261105180001_rsvp.sql` | `check_rate_limit`/`purge_rate_limit_buckets`, `rsvp_responses.client_submission_id`, `private.apply_group_rsvp`, `submit_group_rsvp` (service_role), `set_group_rsvp`, `register_invitation_open`, `get_group_invitation` ampliada (ver `rsvp.md`) |
| `20261214090001_open_rsvp.sql` | Confirmación abierta (F-13): `open_rsvp_submissions.companion_names` y `client_submission_id`; `get_public_invitation` con la configuración en vivo; `get_publication_state` ignora `rsvp`; `submit_open_rsvp` (service_role) y `review_open_rsvp` (ver `rsvp.md` §7) |
| `20261218180001_section_media.sql` | Fotos por sección (MP+1): tabla `event_section_media`, RPC `set_section_media`, `private.invitation_payload` agrega `media` a las secciones con fotos (ver ADR-035) |
| `20261219090001_mvp_plus_section_types.sql` | Cinco valores nuevos de `section_type` (MP+2); van aparte porque no se pueden usar en la misma transacción |
| `20261219090002_mvp_plus_sections.sql` | Cierre en la posición 99, `event_people`, `event_lodgings`, `set_people_order`, tipo y foto en `event_locations`, `invitation_payload` ampliada (ver ADR-037) |
| `20261220090001_event_messages.sql` | Recordatorios y avisos de cambio (MP+3): textos y cambio vigente en `events`, `reminded_at` y `change_notified_at` en `guest_groups`, RPC `set_change_notice` y `mark_group_message` (ver ADR-038) |
| `20261221090001_check_in.sql` | Pase digital y registro de entrada (MP+4): `guest_groups.pass_token`, tabla `check_ins`, RPC `register_check_in` y `void_check_in`; el pase en `get_group_invitation` (ver ADR-039) |

**Pendientes por diseño** (se agregarán en la iteración de cada funcionalidad, con sus pruebas): `accept_organization_invitation`.

### Cómo aplicarlas a un proyecto Supabase Free

Opción recomendada — **CLI** (deja historial de migraciones en el proyecto). En el CLI v3 los comandos apuntan por defecto a una base **local** (Docker): para el proyecto enlazado hay que pasar `--remote` (los scripts `db:push` y `db:types` ya lo incluyen).
```bash
npx supabase login
npm run db:link -- --project-ref <project-ref>
npx supabase migration list --remote          # estado local vs remoto
npx supabase db push --remote --dry-run       # muestra qué se aplicaría, sin cambios
npm run db:push -- --yes                      # aplica las migraciones pendientes
npm run db:types                              # regenera src/lib/supabase/database.types.ts
```

Alternativa — **SQL Editor** del panel: ejecutar cada archivo en orden. No recomendada: el CLI no sabrá qué migraciones están aplicadas.

Reglas: nunca modificar el esquema desde el panel; todo cambio es una nueva migración (`npm run db:new -- <nombre>`). A producción solo con autorización expresa.

### Validación realizada sin proyecto remoto

Las migraciones se aplicaron sobre **PGlite** (PostgreSQL 17 en WebAssembly, herramienta temporal fuera del repositorio) con stubs mínimos de `auth`, `storage` y `extensions` que emulan Supabase, incluidos sus privilegios por defecto en `public`. Resultado: **6/6 migraciones aplicadas y 50/50 pruebas correctas**. Entre ellas:
- aislamiento entre organizaciones;
- viewer sin escritura, y editor sin poder archivar, eliminar ni modificar el estado de confirmación o el token;
- `anon` sin acceso;
- requisitos de publicación;
- habilitación y pausa por el operador;
- capacidad de pases;
- rutas de Storage, portada y purga en cascada;
- CLABE;
- último owner;
- eliminación lógica.

Limitación: los stubs no son Supabase real; por eso se repitieron contra el proyecto `dev` (siguiente apartado).

### Validación contra Supabase real (proyecto `dev`)

- **Prueba de humo** `supabase/tests/rls_smoke.sql`: **36/36 correctas**. Cubre lo mismo que la validación anterior, ahora con `auth`, `storage` y `gen_random_bytes` reales. Se ejecuta en una transacción que **siempre aborta**; se verificó después que no quedaron usuarios, organizaciones, eventos ni archivos.
  ```bash
  npx supabase db query --remote --yes -f supabase/tests/rls_smoke.sql
  ```
- **Asesores de Supabase** (`npx supabase db advisors --remote`):
  - WARN `soft_delete_event` es `SECURITY DEFINER` ejecutable por `authenticated`. **Intencional:** verifica que el usuario sea owner.
  - INFO `platform_operators` y `rate_limit_buckets` tienen RLS sin políticas. **Intencional:** se deniega todo acceso a clientes.
  - INFO índices sin uso: base recién creada.
  - INFO claves foráneas sin índice: resueltas en la migración 0007, salvo las de auditoría a `auth.users`, que se dejan sin índice a propósito.

## 6. Diagnóstico de errores de conexión

| Estado en `/dev/supabase` | Causa probable | Acción |
|---|---|---|
| Falta configuración | Variables vacías o inválidas | Completar `.env.local` y reiniciar `npm run dev` |
| Clave rechazada (401/403) | Publishable key incorrecta o revocada | Copiarla de nuevo desde *API Keys* |
| Proyecto no disponible (5xx) | Proyecto Free **pausado** por inactividad o incidente | Reactivarlo en el panel |
| Tiempo de espera | Red lenta o región lejana | Reintentar; revisar conexión |
| No se pudo contactar | URL mal escrita, DNS o proxy corporativo | Revisar `NEXT_PUBLIC_SUPABASE_URL` |

En el proxy, un fallo de Supabase no bloquea la navegación: se registra `supabase_session_refresh_failed` y el DAL decide (ADR-002).
