# Esquema relacional

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Base: especificación funcional v1.0 (`docs/product/`) y arquitectura v1.0 (`docs/architecture/`).
> Este documento es **diseño**: las migraciones SQL se escribirán en `supabase/migrations/` solo después de su aprobación. No se modifica la base remota en esta iteración.

## 1. Convenciones

| Tema | Convención |
|---|---|
| Nombres | `snake_case`, tablas en plural, en inglés (los valores de enums también). Equivalencias con la especificación en §2. |
| Esquemas | `public`: tablas, vistas y RPC expuestas por la API. `private`: funciones auxiliares, triggers y lógica interna (**no expuesto** por PostgREST). |
| Claves primarias | `uuid` con `default gen_random_uuid()`, salvo catálogos (`templates.id text`) y tablas 1:1 o de unión. |
| Fechas | `timestamptz` para instantes. Fechas/horas "de pared" que el organizador escribe se guardan además como `timestamp` local (`*_local`) junto con la zona del evento (ADR-017). |
| Texto | `text` + `CHECK` de longitud (no `varchar(n)`); se normaliza (`trim`) en la app y se valida en la base. |
| JSON | `jsonb` solo para contenido de presentación validado por zod (tema y contenido de secciones), con `CHECK (jsonb_typeof(x) = 'object')` y tamaño máximo. |
| Auditoría | `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (trigger), `created_by uuid null default auth.uid()` y `updated_by uuid null` (trigger), ambas `→ auth.users(id) on delete set null`. Tablas de solo inserción omiten `updated_*`. |
| Eliminación | `ON DELETE CASCADE` dentro de un evento; `RESTRICT` para catálogos y para organización→eventos; `SET NULL` para referencias a usuarios y referencias opcionales. |
| Invariantes | En `CHECK` cuando son por fila; en **triggers** cuando dependen de otras filas (pases, cuotas, transiciones de estado); en **funciones** cuando requieren varias escrituras atómicas. |
| Privilegios | `REVOKE ALL` a `anon` en todo. A `authenticated` se conceden **privilegios por columna** (`GRANT INSERT (cols…)`, `GRANT UPDATE (cols…)`) para impedir que un cliente modifique columnas sensibles aunque la política RLS permita la fila. |

## 2. Tipos enumerados

| Enum | Valores | Equivalencia en la especificación |
|---|---|---|
| `org_role` | `owner`, `editor`, `viewer` | RN-04 |
| `member_invitation_status` | `pending`, `accepted`, `revoked` | `expirada` se deriva de `expires_at` |
| `event_type` | `wedding`, `xv` | `boda`, `xv_anos` |
| `event_status` | `draft`, `published`, `paused`, `archived` | `borrador`, `publicado`, `pausado`, `archivado` (RN-13); *realizado* es derivado |
| `section_type` | `hero`, `couple_or_host`, `intro`, `story`, `gallery`, `event_details`, `schedule`, `location`, `countdown`, `dress_code`, `gift_registry`, `rsvp`, `footer`, `important_people`, `lodging`, `quote`, `social`, `video` | 18 secciones (ADR-028 y ADR-037, migraciones 0011 y 0022; antes 11 con `cover`, `hosts`, `date`, `gifts`) |
| `template_status` | `active`, `retired` | F-05 |
| `guest_kind` | `named`, `companion` | nominal / acompañante (RN-34, RN-35) |
| `rsvp_status` | `pending`, `attending`, `declined` | `pendiente`, `confirmado`, `no_asiste` (RN-47) |
| `rsvp_source` | `guest`, `organizer`, `open_rsvp` | RN-53 |
| `group_source` | `manual`, `csv_import`, `open_rsvp` | Origen del grupo |
| `open_rsvp_status` | `pending_review`, `approved`, `rejected` | RN-60 |

## 3. Evaluación de entidades solicitadas

| Entidad evaluada | Decisión | Motivo |
|---|---|---|
| `profiles` | ✅ Tabla | Datos visibles del usuario (nombre, correo para la pantalla de miembros), última organización (ADR-018). |
| `organizations` | ✅ Tabla | Tenant. |
| `organization_members` | ✅ Tabla | Membresía y rol. |
| `events` | ✅ Tabla | Núcleo del dominio. |
| `event_settings` | ❌ **Fusionada en `events`** | Relación 1:1 sin reglas de acceso distintas; separarla añadiría joins sin beneficio. Los ajustes (fecha límite, RSVP abierto, mensaje de WhatsApp, campos opcionales) son columnas de `events`. |
| `templates` | ✅ Tabla catálogo | Las plantillas son código (ADR-007), pero una tabla catálogo permite FK, verificar compatibilidad con el tipo de evento en la base y retirar plantillas. Se llena por migración, no por usuarios. |
| `event_sections` | ✅ Tabla | Una fila por sección y evento: visibilidad, orden y contenido simple (`jsonb`). |
| `event_media` | ✅ Tabla | Metadatos de imágenes, cuota y galería. |
| — (nueva, ADR-035) `event_section_media` | ✅ Tabla | Fotos de cada sección, por espacio y en orden. **Migración 0021** |
| — (nueva, ADR-029) `event_publications` | ✅ Tabla | Instantánea JSON de la versión publicada; separa borrador y publicación. **Migración 0013** |
| `guest_groups` | ✅ Tabla | Grupos con pases y enlace personalizado. |
| `guests` | ✅ Tabla | Nominales y acompañantes con su estado RSVP. |
| `invitation_tokens` | ❌ **Columna `guest_groups.access_token`** | Relación 1:1 con el grupo, sin historial requerido (un token revocado responde igual que uno inexistente). Una tabla aparte no aporta seguridad: el aislamiento se logra con privilegios por columna y RPC. |
| `rsvps` | ✅ Como **estado en `guests`** + **historial `rsvp_responses`** | El estado vigente vive en cada invitado (consultas y estadísticas simples); cada envío queda en un historial de solo inserción (RN-51, RN-53). |
| `event_locations` | ✅ Tabla | Lista estructurada, referenciada por los horarios. |
| `event_schedule` | ✅ Tabla `event_schedule_items` | Actividades con hora y ubicación opcional. |
| `gift_registries` | ✅ Tabla | Mesas de regalos (público). |
| — (nueva) `gift_bank_accounts` | ✅ Tabla **privada** | Datos bancarios separados para cumplir D-06 (solo enlace personalizado). |
| `qr_codes` | ❌ **No se persiste** | El QR se genera bajo demanda a partir de la URL vigente (ADR-013). Guardarlo duplicaría el token y quedaría obsoleto al regenerarlo. |
| `check_ins` | ✅ Tabla | Registro de entrada (MP+4, migración 0025), §6.1. |
| `subscriptions` | 🔜 **Evolución** (§6) | Sin pagos en el MVP. Se prepara el punto de extensión en `event_enablements`. Ver decisión **DB-01**. |
| — (nueva) `organization_invitations` | ✅ Tabla | Invitaciones de miembros (F-02). |
| — (nueva) `platform_operators` | ✅ Tabla | Operadores de plataforma (ADR-023). |
| — (nueva) `event_enablements` | ✅ Tabla | Habilitación comercial por evento (D-01). Tabla aparte para que el operador solo pueda escribir aquí. |
| — (nueva) `open_rsvp_submissions` | ✅ Tabla | Respuestas por revisar del RSVP abierto (F-13). |
| — (nueva) `rate_limit_buckets` | ✅ Tabla interna | Rate limiting en PostgreSQL (ADR-015). |

### 3.1 Ajuste a ADR-006 (propuesta ADR-027)
ADR-006 proponía guardar toda la invitación en un único `jsonb`. Con este diseño:
- El **tema** sigue en `events.theme` (`jsonb`).
- Cada **sección** es una fila de `event_sections` con `content jsonb` para campos simples (títulos, textos, listas cortas como anfitriones o hitos).
- Las **listas con relaciones o privacidad propia** se normalizan: ubicaciones, horarios, mesas de regalos, cuentas bancarias, imágenes (portada por FK y galería por posición).

Motivos: integridad referencial (horario→ubicación, portada→imagen; RN-31 sin referencias rotas en JSON), privacidad por tabla (D-06), restricciones únicas de visibilidad y orden, y escrituras más pequeñas. Registrado como **ADR-027** (reemplaza parcialmente ADR-006).

## 4. Tablas del MVP

### 4.1 `profiles`
**Propósito:** perfil público dentro de la plataforma de cada usuario de Auth.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | — | PK, FK → `auth.users(id)` **on delete cascade** |
| `email` | `text` | no | — | Sincronizado desde `auth.users` por trigger; minúsculas |
| `full_name` | `text` | no | — | `char_length` 2–80 |
| `last_organization_id` | `uuid` | sí | — | FK → `organizations(id)` on delete set null |
| `must_change_password` | `boolean` | no | `false` | Contraseña temporal entregada por el superadmin (0018). Legible por el usuario; solo la limpia `complete_password_change()` y la marca la clave secreta |
| `created_at`, `updated_at` | `timestamptz` | no | `now()` | |

- **Relaciones:** 1:1 con `auth.users`; 1:N con `organization_members`.
- **Índices:** PK.
- **Creación:** trigger `private.handle_new_user` (AFTER INSERT en `auth.users`): crea perfil, organización personal y membresía `owner` (RN-02).
- **Columnas editables por el usuario:** `full_name`, `last_organization_id`.

### 4.2 `organizations`
**Propósito:** tenant que agrupa eventos y miembros.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `name` | `text` | no | — | 2–80 |
| `is_personal` | `boolean` | no | `false` | Marca la organización creada al registrarse |
| auditoría completa | | | | `created_*`, `updated_*` |

- **Relaciones:** 1:N `organization_members`, `organization_invitations`, `events`.
- **Eliminación:** solo owner y solo si **no tiene eventos** (FK `events.organization_id` con `RESTRICT`); borra en cascada miembros e invitaciones. Ver **DB-02**.

### 4.3 `organization_members`
**Propósito:** pertenencia de un usuario a una organización con un rol.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `organization_id` | `uuid` | no | — | FK → `organizations` **cascade** |
| `user_id` | `uuid` | no | — | FK → `profiles(id)` **cascade** (permite *embedding* en PostgREST) |
| `role` | `org_role` | no | — | |
| `invited_by` | `uuid` | sí | — | FK → `auth.users` set null |
| `created_at`, `updated_at` | `timestamptz` | no | `now()` | |

- **PK:** (`organization_id`, `user_id`).
- **Índices:** `(user_id)` para "mis organizaciones" y para las funciones de RLS.
- **Trigger:** `private.ensure_org_has_owner` (BEFORE UPDATE/DELETE) impide dejar la organización sin owner (RN-05).
- **Escritura:** solo owner (rol y eliminación). Las altas ocurren por trigger de registro o por `accept_organization_invitation`.

### 4.4 `organization_invitations`
**Propósito:** invitación de un correo a unirse con un rol (F-02).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `organization_id` | `uuid` | no | — | FK cascade |
| `email` | `text` | no | — | minúsculas, formato de correo, ≤ 254 |
| `role` | `org_role` | no | — | |
| `token_hash` | `bytea` | no | — | **Único.** SHA-256 del token; el token en claro solo existe en el correo/enlace |
| `status` | `member_invitation_status` | no | `'pending'` | |
| `expires_at` | `timestamptz` | no | `now() + interval '7 days'` | RN-06 |
| `accepted_by` | `uuid` | sí | — | FK → `auth.users` set null |
| `accepted_at` | `timestamptz` | sí | — | |
| auditoría completa | | | | `created_by` = quien invita |

- **Índices:** único parcial (`organization_id`, `email`) `WHERE status = 'pending'`; `token_hash` único.
- **Nota:** el token se genera en el servidor (`crypto.randomBytes(32)`), se envía por correo y solo se guarda su hash. Reenviar = revocar + crear nueva.

### 4.5 `platform_operators`
**Propósito:** usuarios del equipo con acceso al panel de habilitación (ADR-023).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `user_id` | `uuid` | no | — | PK, FK → `auth.users` cascade |
| `note` | `text` | sí | — | ≤ 200 |
| `created_at` | `timestamptz` | no | `now()` | |

- **Escritura:** solo por SQL administrativo o `npm run admin:grant` (clave secreta); sin privilegios para `authenticated`.
- **Rol (ADR-032, 0017):** superadministrador. `private.is_platform_admin()` exige además sesión con MFA (`aal2`).

### 4.5c `event_subscription_history` (ADR-032, migración 0018)
**Propósito:** historial de la suscripción unitaria de cada evento (la vigente vive en `event_enablements`).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `bigint` identity | no | — | PK |
| `event_id` | `uuid` | no | — | FK → `events` cascade |
| `action` | `text` | no | — | `activated`, `renewed`, `cancelled` |
| `enabled_until` | `timestamptz` | sí | — | Vigencia asignada |
| `reference`, `notes` | `text` | sí | — | ≤ 200 / ≤ 500 (privadas) |
| `actor_id` | `uuid` | sí | — | FK → `auth.users` set null |
| `created_at` | `timestamptz` | no | `now()` | |

- RLS: `SELECT` solo `is_platform_admin()`; escritura solo por `admin_set_event_subscription`.

### 4.5b `platform_audit_log` (ADR-032, migración 0017)
**Propósito:** bitácora de solo inserción de accesos y cambios del superadmin en organizaciones de las que no es miembro.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `bigint` identity | no | — | PK |
| `created_at` | `timestamptz` | no | `now()` | |
| `actor_id` | `uuid` | sí | — | FK → `auth.users` set null |
| `action` | `text` | no | — | `^[a-z_.]{3,60}$` (`write.insert/update/delete`, `support.*`, `admin.*`) |
| `organization_id` | `uuid` | sí | — | Sin FK (sobrevive a la organización) |
| `entity`, `entity_id` | `text` | sí | — | Tabla e id afectados |
| `details` | `jsonb` | no | `{}` | Objeto ≤ 4 KB; en escrituras solo **nombres** de columnas modificadas (sin valores) |

- RLS: `SELECT` solo `is_platform_admin()`. Sin `INSERT/UPDATE/DELETE` para clientes: escriben el trigger `private.audit_platform_write` (en 16 tablas de negocio; omite cascadas y efectos de otros triggers) y la RPC `log_platform_access`.

### 4.6 `templates`
**Propósito:** catálogo de plantillas disponibles (espejo del registro en código).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `text` | no | — | PK, `^[a-z0-9-]{3,40}$` (p. ej. `romantic`) |
| `name` | `text` | no | — | 2–60 |
| `event_types` | `event_type[]` | no | — | `cardinality ≥ 1` |
| `status` | `template_status` | no | `'active'` | |
| `sort_order` | `smallint` | no | `0` | |
| `created_at`, `updated_at` | `timestamptz` | no | `now()` | |

- **Datos:** insertados por **migración** (existen en todos los entornos). Una prueba unitaria verifica que el catálogo de la base y `src/templates/registry.ts` coinciden.
- **Eliminación:** `RESTRICT` desde `events.template_id`; se retira con `status = 'retired'`.

### 4.7 `events`
**Propósito:** evento y su configuración general (incluye lo que se evaluó como `event_settings`).

| Columna | Tipo | Nulo | Default | Restricciones / notas |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `organization_id` | `uuid` | no | — | FK → `organizations` **restrict**; inmutable |
| `type` | `event_type` | no | — | Inmutable (RN-09) |
| `name` | `text` | no | — | 3–100. **Privado** (nombre interno) |
| `slug` | `text` | no | — | **Único global**; `^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$`; inmutable si `published_at` no es nulo (RN-12) |
| `status` | `event_status` | no | `'draft'` | Transiciones validadas por trigger |
| `timezone` | `text` | no | — | Zona IANA válida (trigger contra `pg_timezone_names`) |
| `starts_at_local` | `timestamp` | no | — | Fecha/hora de pared |
| `starts_at` | `timestamptz` | no | — | **Calculada** por trigger: `starts_at_local AT TIME ZONE timezone` |
| `rsvp_deadline_local` | `timestamp` | sí | — | |
| `rsvp_deadline` | `timestamptz` | sí | — | Calculada; `CHECK (rsvp_deadline < starts_at)` (RN-55) |
| `template_id` | `text` | sí | — | FK → `templates` restrict; compatible con `type` (trigger) |
| `theme` | `jsonb` | no | `'{}'` | objeto; `pg_column_size ≤ 16 KB`; validado por zod (incluye `schemaVersion`) |
| `cover_media_id` | `uuid` | sí | — | FK → `event_media(id)` **on delete set null** (RN-31); debe pertenecer al evento (trigger) |
| `open_rsvp_enabled` | `boolean` | no | `false` | RN-58 |
| `open_rsvp_max_attendees` | `smallint` | no | `1` | 1–10 |
| `rsvp_ask_message` | `boolean` | no | `false` | S-06 |
| `rsvp_ask_dietary` | `boolean` | no | `false` | S-06 |
| `whatsapp_template` | `text` | sí | — | ≤ 1000; debe contener `{enlace}`; nulo = texto por defecto del tipo |
| `reminder_template` | `text` | sí | — | Recordatorio (0024): mismas reglas |
| `change_template` | `text` | sí | — | Aviso de cambio (0024): además debe contener `{cambio}` |
| `change_notice`, `change_notice_at` | `text`, `timestamptz` | sí | — | Cambio vigente (3–300) y desde cuándo se avisa; ambos o ninguno. Escribir con `set_change_notice` |
| `description` | `text` | sí | — | ≤ 500. **Nota interna privada** (migración 0009, decisión 2026-11-04); nunca se publica |
| `published_at` | `timestamptz` | sí | — | Primera publicación (fija el slug) |
| `archived_at` | `timestamptz` | sí | — | |
| `deleted_at` | `timestamptz` | sí | — | Eliminación lógica (S-09) |
| `version` | `integer` | no | `1` | Incrementada por trigger; control optimista del editor (S-08) |
| auditoría completa | | | | |

- **Índices:** `slug` único; `(organization_id) WHERE deleted_at IS NULL`; `(deleted_at) WHERE deleted_at IS NOT NULL` (purga).
- **Relaciones:** N:1 `organizations`, `templates`; 1:1 `event_enablements`; 1:N con todas las tablas del evento.
- **Triggers:**
  - `private.events_before_write` (BEFORE INSERT/UPDATE): normaliza slug; calcula `starts_at`/`rsvp_deadline`; valida zona; inmutabilidad (`organization_id`, `type`, `slug` tras publicar); transiciones `draft→published`, `published⇄paused`, `{draft,published,paused}→archived` (archivado es final); **requisitos de publicación** (RN-11: plantilla, ≥ 1 ubicación, fecha límite si la sección RSVP es visible, habilitación vigente); archivar y `deleted_at` solo por owner; fija `published_at`/`archived_at`; incrementa `version`.
  - `private.events_after_insert`: crea las 18 filas de `event_sections` (migraciones 0012 y 0023) con valores por defecto del tipo y la fila de `event_enablements` (`is_enabled = false`).
- **Columnas escribibles por `authenticated`:** INSERT (`organization_id`, `type`, `name`, `slug`, `timezone`, `starts_at_local`); UPDATE (`name`, `slug`, `status`, `timezone`, `starts_at_local`, `rsvp_deadline_local`, `template_id`, `theme`, `cover_media_id`, `open_rsvp_enabled`, `open_rsvp_max_attendees`, `rsvp_ask_message`, `rsvp_ask_dietary`, `whatsapp_template` y, desde 0024, `reminder_template`, `change_template`, `change_notice`, `change_notice_at`). `deleted_at` solo mediante `soft_delete_event` (RLS exige que la fila resultante de un UPDATE siga siendo visible por la política SELECT, que oculta los eventos eliminados).
- **Disponibilidad pública efectiva:** `status = 'published' AND deleted_at IS NULL AND` habilitación vigente.

### 4.8 `event_enablements`
**Propósito:** habilitación comercial por evento (D-01, F-03). Punto de extensión para pagos futuros.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `event_id` | `uuid` | no | — | PK, FK → `events` cascade |
| `is_enabled` | `boolean` | no | `false` | |
| `enabled_until` | `timestamptz` | sí | — | Vigencia opcional |
| `reference` | `text` | sí | — | ≤ 200 (referencia del pago externo); **privado** (solo operador) |
| `updated_by` | `uuid` | sí | — | FK → `auth.users` set null |
| `created_at`, `updated_at` | `timestamptz` | no | `now()` | |

- **Trigger:** `private.enablement_after_update`: si se deshabilita (o se acorta la vigencia a una fecha pasada) un evento `published`, lo pasa a `paused` (RN-08).
- **Vencimiento:** no requiere tareas programadas: la disponibilidad pública compara `enabled_until` con `now()`; el panel muestra "Habilitación vencida".
- **Miembros** leen `is_enabled` y `enabled_until` mediante privilegios por columna (sin `reference`); el operador lee `reference` solo con `operator_search_events` (ver `rls-policies.md` §4.2).

### 4.9 `event_sections`
**Propósito:** configuración de cada una de las 11 secciones del evento.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `type` | `section_type` | no | — | |
| `is_visible` | `boolean` | no | según tipo | |
| `sort_order` | `smallint` | no | — | 0–10 |
| `content` | `jsonb` | no | `'{}'` | objeto; ≤ 32 KB; esquema zod por tipo con `schemaVersion` |
| `created_at`, `updated_at`, `updated_by` | | | | |

- **Restricciones:** único (`event_id`, `type`); único (`event_id`, `sort_order`) **DEFERRABLE INITIALLY DEFERRED** (permite intercambiar posiciones en una transacción); `CHECK (type <> 'cover' OR (is_visible AND sort_order = 0))` (RN-24).
- **Escritura:** solo UPDATE de `is_visible`, `sort_order`, `content` (las filas las crea el trigger; no hay INSERT/DELETE para clientes).
- **Actualización ADR-028:** 13 tipos, `schema_version` por sección, `sort_order` 0–12, `hero` primero y `footer` último (ambos visibles). El contenido vigente por tipo está en `docs/architecture/invitation-engine.md` §2.
- **Actualización ADR-037 (migración 0023):** 18 tipos; `sort_order` 0–99, con el cierre siempre en 99 y las demás en 1–98.
- **Contenido por tipo (diseño original, reemplazado por ADR-028):** `cover` {title, subtitle, phrase}; `hosts` {items[{role, names}] ≤ 12}; `story` {title, text ≤ 2000, milestones[{date, text}] ≤ 10}; `gallery` {title}; `date` {note}; `schedule` {intro}; `location` {intro}; `countdown` {zeroMessage, afterMessage}; `dress_code` {code, description, suggestedColors[], avoidColors[]}; `gifts` {intro, envelopeText}; `rsvp` {intro}. Las listas relacionales viven en sus tablas.

### 4.10 `event_media`
**Propósito:** imágenes del evento almacenadas en Storage (F-08).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK; también es el nombre base del archivo |
| `event_id` | `uuid` | no | — | FK cascade |
| `path_large` | `text` | no | — | `org/{orgId}/event/{eventId}/{id}-1600.webp` (validado contra el evento por trigger) |
| `path_small` | `text` | no | — | `…/{id}-800.webp` |
| `width`, `height` | `integer` | no | — | 1–4000 (de la variante grande) |
| `bytes` | `integer` | no | — | > 0; suma de ambas variantes; ≤ 10 MB |
| `alt_text` | `text` | sí | — | ≤ 150 |
| `gallery_position` | `smallint` | sí | — | 0–19; nulo = no está en la galería |
| auditoría completa | | | | |

- **Índices:** `(event_id)`; `(event_id, gallery_position) WHERE gallery_position IS NOT NULL`.
- **Triggers:** `private.enforce_media_limits` (BEFORE INSERT/UPDATE): cuota ≤ 60 MB por evento y ≤ 20 imágenes en galería (D-05, RN-28).
- **Escritura:** INSERT solo vía Server Action tras verificar el objeto (con RLS de editor); UPDATE de `alt_text`, `gallery_position`; DELETE por editor (la app borra después los objetos de Storage).
- Nota: la imagen de portada se referencia desde `events.cover_media_id` y cuenta en la cuota, no en las 20 de galería.

#### 4.10.1 `event_section_media` (migración 0021)
**Propósito:** fotos propias de una sección (MP+1, ADR-035).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `section_id` | `uuid` | no | — | FK compuesta (`section_id`, `event_id`) → `event_sections`, cascade |
| `event_id` | `uuid` | no | — | Mismo evento para la sección y la foto |
| `media_id` | `uuid` | no | — | FK compuesta (`media_id`, `event_id`) → `event_media`, cascade |
| `slot` | `text` | no | — | `background` o `photos` |
| `position` | `smallint` | no | — | 0–9 |
| `created_at` | `timestamptz` | no | `now()` | |

- **PK:** (`section_id`, `slot`, `position`). **Único:** (`section_id`, `slot`, `media_id`).
- **Escritura:** solo con `set_section_media`. El límite por sección es de la plantilla y lo valida la Server Action.

### 4.11 `event_locations`
**Propósito:** lugares del evento (F-07, sección Ubicación; RN-11 exige ≥ 1 para publicar).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `name` | `text` | no | — | 2–100 |
| `address` | `text` | no | — | 5–300 |
| `maps_url` | `text` | sí | — | `https://` en dominios de Google Maps (S-11) |
| `waze_url` | `text` | sí | — | `https://` en dominios de Waze |
| `directions` | `text` | sí | — | ≤ 500 |
| `kind` | `text` | sí | — | `ceremony` o `reception`; nulo = otro (migración 0023) |
| `media_id` | `uuid` | sí | — | Foto del mismo evento (FK compuesta); al eliminarla queda nulo |
| `sort_order` | `smallint` | no | `0` | |
| auditoría completa | | | | |

- **Restricciones:** único (`id`, `event_id`) para FK compuesta; máximo 5 por evento (trigger genérico `private.enforce_max_rows`).
- **Índices:** `(event_id, sort_order)`.

#### 4.11.1 `event_people` (migración 0023)
**Propósito:** personas importantes (MP+2, ADR-037). Máximo 9 por evento.

| Columna | Tipo | Nulo | Restricciones |
|---|---|---|---|
| `id`, `event_id` | `uuid` | no | PK; FK cascade |
| `name` | `text` | no | 2–80 |
| `role` | `text` | sí | ≤ 60 |
| `phrase` | `text` | sí | ≤ 200 |
| `media_id` | `uuid` | sí | Foto del mismo evento (FK compuesta); al eliminarla queda nulo |
| `sort_order` | `smallint` | no | Las nuevas van al final (100); `set_people_order` asigna 0…n-1 |
| auditoría completa | | | |

- **Orden:** RPC `set_people_order(event_id, ids)`, `SECURITY INVOKER`; exige la lista completa.

#### 4.11.2 `event_lodgings` (migración 0023)
**Propósito:** hoteles sugeridos. Máximo 5 por evento.

| Columna | Tipo | Nulo | Restricciones |
|---|---|---|---|
| `id`, `event_id` | `uuid` | no | PK; FK cascade |
| `name` | `text` | no | 2–100 |
| `address` | `text` | sí | ≤ 300 |
| `phone` | `text` | sí | Teléfono del hotel, 7–30 caracteres |
| `booking_url` | `text` | sí | `https://`, ≤ 500 |
| `discount_code` | `text` | sí | ≤ 60 |
| `price_note`, `distance_note` | `text` | sí | ≤ 80 |
| `sort_order` y auditoría | | no | |

- **RLS de ambas:** leen los miembros del evento; escriben owner y editor en eventos no archivados. `anon` sin acceso: los invitados las ven solo en el JSON publicado.

### 4.12 `event_schedule_items`
**Propósito:** actividades del itinerario (sección Horarios).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | |
| `starts_at_local` | `timestamp` | no | — | Hora de pared en la zona del evento (no requiere conversión: se muestra tal cual, ADR-017) |
| `title` | `text` | no | — | 2–100 |
| `description` | `text` | sí | — | ≤ 300 |
| `location_id` | `uuid` | sí | — | |
| `sort_order` | `smallint` | no | `0` | |
| auditoría completa | | | | |

- **FK:** `event_id → events` cascade; (`location_id`, `event_id`) → `event_locations(id, event_id)` **ON DELETE SET NULL (location_id)** (garantiza que la ubicación sea del mismo evento).
- **Restricciones:** máximo 15 por evento.
- **Índices:** `(event_id, starts_at_local)`.

### 4.13 `gift_registries` (público)
| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `name` | `text` | no | — | 2–80 (p. ej. "Liverpool") |
| `url` | `text` | no | — | `https://`, ≤ 500 |
| `sort_order` | `smallint` | no | `0` | |
| auditoría completa | | | | |

Máximo 10 por evento. Índice `(event_id, sort_order)`.

### 4.14 `gift_bank_accounts` (**privado**, D-06)
| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `holder_name` | `text` | no | — | 2–100 |
| `bank_name` | `text` | no | — | 2–60 |
| `clabe` | `text` | sí | — | 18 dígitos + dígito verificador válido (`private.is_valid_clabe`, función `IMMUTABLE`) |
| `account_number` | `text` | sí | — | 4–30 dígitos |
| `notes` | `text` | sí | — | ≤ 200 |
| `sort_order` | `smallint` | no | `0` | |
| auditoría completa | | | | |

- `CHECK (clabe IS NOT NULL OR account_number IS NOT NULL)`; máximo 3 por evento.
- Solo miembros del evento (RLS) y la RPC `get_group_invitation` la leen; **nunca** `get_public_invitation`.

### 4.15 `guest_groups`
**Propósito:** grupo familiar o invitación individual con N pases y enlace personalizado (RN-32 a RN-39, RN-42).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `name` | `text` | no | — | 2–100 (visible para el invitado) |
| `passes` | `smallint` | no | — | 1–20 (S-14) |
| `phone_e164` | `text` | sí | — | `^\+[1-9][0-9]{7,14}$` (**privado**) |
| `label` | `text` | sí | — | ≤ 40 (p. ej. "Novia"; **privado**) |
| `internal_notes` | `text` | sí | — | ≤ 1000 (**privado**, RN-38) |
| `access_token` | `text` | no | `private.generate_token(18)` | **Único**; base64url de 24 caracteres (144 bits, ADR-012); `^[A-Za-z0-9_-]{24}$` |
| `token_rotated_at` | `timestamptz` | sí | — | Última regeneración |
| `source` | `group_source` | no | `'manual'` | |
| `sent_at` | `timestamptz` | sí | — | Marca de "enviado" (RN-68) |
| `reminded_at`, `change_notified_at` | `timestamptz` | sí | — | Último recordatorio y último aviso de cambio (0024). Se marcan con `mark_group_message` |
| `pass_token` | `text` | no | `private.generate_token(18)` | Token del pase de acceso (0025); único y distinto de `access_token` |
| `first_opened_at`, `last_opened_at` | `timestamptz` | sí | — | RN-71 |
| `open_count` | `integer` | no | `0` | |
| auditoría completa | | | | |

- **Restricciones:** único (`id`, `event_id`) para FK compuestas.
- **Índices:** `access_token` único; `(event_id, name)`; `(event_id, sent_at)`.
- **Triggers:** `private.enforce_group_capacity`: suma de pases del evento ≤ 1000 (S-14); `passes` ≥ nominales y ≥ asistentes confirmados (RN-37).
- **Columnas escribibles:** INSERT (`event_id`, `name`, `passes`, `phone_e164`, `label`, `internal_notes`); UPDATE (`name`, `passes`, `phone_e164`, `label`, `internal_notes`, `sent_at`, `reminded_at`, `change_notified_at`). `access_token`, `pass_token` y los campos de apertura **no** son escribibles por clientes.

### 4.16 `guests`
**Propósito:** persona invitada (nominal) o acompañante registrado en un pase libre, con su estado RSVP vigente.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `group_id` | `uuid` | no | — | |
| `event_id` | `uuid` | no | — | Desnormalizado para RLS e índices |
| `kind` | `guest_kind` | no | `'named'` | |
| `full_name` | `text` | no | — | 2–100 |
| `is_child` | `boolean` | no | `false` | S-12 |
| `rsvp_status` | `rsvp_status` | no | `'pending'` | |
| `dietary_notes` | `text` | sí | — | ≤ 200 (S-06; **privado** salvo para su propio grupo) |
| `responded_at` | `timestamptz` | sí | — | |
| `response_source` | `rsvp_source` | sí | — | |
| `sort_order` | `smallint` | no | `0` | |
| `is_primary` | `boolean` | no | `false` | Invitado principal opcional (0016): máximo uno por grupo (`guests_one_primary_per_group`), solo `named` (`guests_primary_named`) |
| auditoría completa | | | | |

- **FK:** (`group_id`, `event_id`) → `guest_groups(id, event_id)` **cascade** (impide que un invitado apunte a un grupo de otro evento).
- **Restricciones:** `CHECK (kind = 'named' OR rsvp_status = 'attending')` (un acompañante existe solo si asiste).
- **Índices:** `(group_id, sort_order)`; `(event_id, rsvp_status)`.
- **Trigger:** `private.enforce_group_capacity`: nominales ≤ pases; asistentes (nominales confirmados + acompañantes) ≤ pases (RN-36).
- **Trigger (0016):** `private.enforce_unique_guest_name`: dos nominales del mismo grupo no pueden tener el mismo nombre normalizado (`DUPLICATE_GUEST_NAME`). Ver `docs/architecture/guests.md` §3.
- **Columnas escribibles por clientes:** INSERT (`group_id`, `event_id`, `full_name`, `is_child`, `sort_order`) con `kind = 'named'` forzado por política; UPDATE (`full_name`, `is_child`, `sort_order`); DELETE. Los campos RSVP y los acompañantes **solo** cambian mediante funciones (`submit_group_rsvp`, `set_group_rsvp`, `review_open_rsvp`), que además registran historial.

### 4.17 `rsvp_responses`
**Propósito:** historial de solo inserción de cada confirmación (RN-51, RN-53) y mensaje a los anfitriones.

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id`, `group_id` | `uuid` | no | — | FK compuesta → `guest_groups(id, event_id)` cascade |
| `source` | `rsvp_source` | no | — | |
| `submitted_by` | `uuid` | sí | — | FK → `auth.users` set null (organizador; nulo si fue el invitado) |
| `attending_count` | `smallint` | no | — | ≥ 0 |
| `declined_count` | `smallint` | no | — | ≥ 0 |
| `message` | `text` | sí | — | ≤ 500 (S-06) |
| `snapshot` | `jsonb` | no | — | Estado de cada persona tras el envío (ids, nombres, estados) |
| `client_submission_id` | `uuid` | sí | — | Id de envío del formulario (0019): único por grupo; evita duplicar por reintentos |
| `created_at` | `timestamptz` | no | `now()` | |

- **Índices:** `(event_id, created_at desc)` (actividad reciente); `(group_id, created_at desc)`.
- Sin UPDATE/DELETE para clientes.

### 4.18 `open_rsvp_submissions`
**Propósito:** respuestas del enlace genérico pendientes de revisión (F-13).

| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK |
| `event_id` | `uuid` | no | — | FK cascade |
| `full_name` | `text` | no | — | 2–100 |
| `attendees` | `smallint` | no | — | 1–10 (≤ `open_rsvp_max_attendees`, verificado en la RPC) |
| `attending` | `boolean` | no | — | |
| `phone_e164` | `text` | sí | — | E.164 |
| `message` | `text` | sí | — | ≤ 500 |
| `status` | `open_rsvp_status` | no | `'pending_review'` | |
| `reviewed_by` | `uuid` | sí | — | FK → `auth.users` set null |
| `reviewed_at` | `timestamptz` | sí | — | |
| `resulting_group_id` | `uuid` | sí | — | FK → `guest_groups(id)` set null |
| `companion_names` | `text[]` | no | `{}` | ≤ 9 nombres de 2–100 (S-05; migración 0020) |
| `client_submission_id` | `uuid` | sí | — | Idempotencia: único por (`event_id`, `client_submission_id`) (0020) |
| `created_at`, `updated_at` | `timestamptz` | no | `now()` | |

- **Índices:** `(event_id, status, created_at desc)`.
- Inserción solo por `submit_open_rsvp`; revisión solo por `review_open_rsvp`. Máximo 300 solicitudes `pending_review` por evento (verificado en `submit_open_rsvp`).

### 4.19 `rate_limit_buckets` (interna)
| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `key` | `text` | no | — | HMAC de IP + propósito (nunca IP en claro) |
| `window_start` | `timestamptz` | no | — | |
| `hits` | `integer` | no | `1` | |

PK (`key`, `window_start`). Sin acceso para `anon`/`authenticated`; solo `private.check_rate_limit` (vía RPC de `service_role`). Limpieza de ventanas expiradas con `purge_rate_limit_buckets()`.

### 4.20 `event_publications` (ADR-029, migración 0013)
| Columna | Tipo | Nulo | Default | Restricciones |
|---|---|---|---|---|
| `event_id` | `uuid` | no | — | PK, FK → `events(id)` on delete cascade |
| `payload` | `jsonb` | no | — | Instantánea de `private.invitation_payload(event_id, true)` (lista blanca) |
| `published_at` | `timestamptz` | no | `now()` | |
| `published_by` | `uuid` | sí | — | FK → `auth.users` set null |

- RLS: `SELECT` con `can_read_event`; `GRANT SELECT` solo de `event_id`, `published_at`, `published_by` (el `payload` solo lo lee `get_public_invitation`). Sin escritura directa: solo `publish_invitation` y el trigger `events_after_publish` (borrador → publicado sin instantánea).

## 5. Vistas (`security_invoker = true`, respetan RLS)

| Vista | Propósito | Columnas principales |
|---|---|---|
| `guest_group_summary` | Lista de invitados con estado derivado (RN-48) y filtros | datos del grupo (sin token si se prefiere en listados), `named_count`, `named_attending`, `named_declined`, `named_pending`, `companions`, `attending_total`, `rsvp_state` (`no_response`/`partial`/`responded`), `last_response_at` |
| `event_stats` | Indicadores del dashboard en una consulta (F-16) | `passes_total`, `people_attending`, `people_declined`, `people_pending`, `unused_passes`, `groups_by_state`, `groups_sent`, `groups_opened`, `children_attending`, `open_rsvp_pending`, desglose por `label` (consulta aparte) |

## 6. Evolución (no se crea en el MVP)

### 6.1 `check_ins` (implementada en MP+4, migración 0025)
Entradas al evento por número de personas (ADR-039).

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `event_id`, `group_id` | `uuid` | FK compuesta a `guest_groups`, en cascada |
| `people` | `smallint` | Personas que entraron (1–20) |
| `method` | `text` | `qr` o `manual` |
| `client_submission_id` | `uuid` | Único por grupo: un reintento no duplica |
| `created_at`, `created_by` | `timestamptz`, `uuid` | Cuándo y quién registró |
| `voided_at`, `voided_by` | `timestamptz`, `uuid` null | Entrada deshecha: no cuenta, pero se conserva |

- **RLS:** lectura para miembros de la organización. Nadie escribe directamente.
- **`register_check_in(event, group, people, method, submission)`:** owner y editor. Bloquea el grupo y rechaza con `CHECK_IN_FULL` si se superan los pases.
- **`void_check_in(id)`:** owner y editor. Deshace una entrada.

### 6.2 `subscriptions` / pagos
Mientras el cobro sea externo, `event_enablements` es la fuente de verdad. Evolución prevista:
- `plans` (catálogo: límites de eventos, pases, almacenamiento).
- `subscriptions` (`organization_id`, `plan_id`, `status`, `provider`, `provider_customer_id`, `provider_subscription_id`, `current_period_end`) o `orders` por evento.
- `event_enablements` añadiría `source` (`manual` | `order` | `subscription`) y la referencia correspondiente; la regla de publicación (trigger) no cambia: sigue leyendo `event_enablements`.

## 7. Funciones (resumen; detalle de permisos en `rls-policies.md`)

Solo se proponen funciones con una justificación concreta:

| Función | Esquema | Tipo | Justificación |
|---|---|---|---|
| `is_org_member`, `has_org_role`, `can_read_event`, `can_edit_event`, `is_event_owner`, `is_platform_operator`, `shares_organization` | `private` | `SECURITY DEFINER STABLE` | Usadas por las políticas RLS; evitan recursión de políticas sobre `organization_members` y centralizan la regla de acceso |
| `generate_token(n)` | `private` | `VOLATILE` | Tokens con `extensions.gen_random_bytes` (ADR-012) usados por el `DEFAULT` y por la regeneración |
| `is_valid_clabe(text)` | `private` | `IMMUTABLE` | `CHECK` de CLABE (S-01) |
| Triggers (`handle_new_user`, `sync_profile_email`, `set_audit_fields`, `events_before_write`, `events_after_insert`, `enablement_after_update`, `ensure_org_has_owner`, `enforce_group_capacity`, `enforce_media_limits`, `enforce_max_rows`) | `private` | trigger | Invariantes que dependen de otras filas y no pueden expresarse con `CHECK` |
| `apply_group_rsvp(...)` | `private` | interna | Lógica única de RSVP (pases, pertenencia, acompañantes, historial) compartida por las RPC del invitado y del organizador (sin duplicar reglas) |
| `get_public_invitation(slug)` | `public` | RPC, solo `service_role` | Lectura pública con lista blanca de campos (ADR-005) |
| `get_group_invitation(token)` | `public` | RPC, solo `service_role` | Lectura del grupo por token sin acceso a otros grupos |
| `submit_group_rsvp(token, payload)` | `public` | RPC, solo `service_role` | Confirmación sin cuenta, atómica, con fecha límite evaluada en la base |
| `submit_open_rsvp(slug, payload)` | `public` | RPC, solo `service_role` | Inserción pública controlada (RSVP abierto activo, límites) |
| `register_invitation_open(token)` | `public` | RPC, solo `service_role` | Actualiza contadores de apertura sin exponer escritura sobre `guest_groups` |
| `check_rate_limit(key, max, window)` | `public` | RPC, solo `service_role` | Contador atómico (ADR-015) |
| `purge_rate_limit_buckets()` | `public` | RPC, solo `service_role` | Mantenimiento |
| `set_group_rsvp(group_id, payload)` | `public` | RPC, `authenticated` | Confirmación manual del organizador: mismas reglas e historial; columnas RSVP no son escribibles directamente |
| `regenerate_group_token(group_id)` | `public` | RPC, `authenticated` | `access_token` no es escribible por clientes (RN-43) |
| `import_guest_groups(event_id, payload)` | `public` | RPC, `authenticated`, `SECURITY INVOKER` | Inserción todo-o-nada de grupos e invitados enlazados (RN-40); PostgREST no puede insertar padres e hijos con ids nuevos en una sola petición |
| `review_open_rsvp(submission_id, decision, target_group_id)` | `public` | RPC, `authenticated` | Aprobar crea grupo/invitados confirmados y actualiza la solicitud de forma atómica |
| `accept_organization_invitation(token)` | `public` | RPC, `authenticated` | Crea la membresía de un usuario que aún no es miembro (RLS no puede permitirlo) verificando correo del JWT, hash y expiración |
| `is_slug_available(slug)` | `public` | RPC, `authenticated` | El slug es único global pero RLS solo deja ver eventos propios; responde únicamente sí/no. **Migración 0009** |
| `create_initial_organization(name)` | `public` | RPC, `authenticated` | Organización inicial solo para usuarios sin ninguna (DB-03). **Migración 0008** |
| `save_invitation_draft(event_id, expected_version, theme, sections)` | `public` | RPC, `authenticated`, `SECURITY INVOKER` | Guardado atómico del borrador (tema + todas las secciones) con control de versión. **Migración 0013** |
| `publish_invitation(event_id)` / `get_publication_state(event_id)` | `public` | RPC, `authenticated` (verifican `can_edit_event` / `can_read_event`) | Publicar instantánea y consultar cambios sin publicar (ADR-029). **Migración 0013** |
| `set_primary_guest(group_id, guest_id)` / `move_guest(guest_id, target_group_id)` | `public` | RPC, `authenticated` (INVOKER / DEFINER con `can_edit_event`) | Principal opcional único y corrección de grupo (0016) |
| `regenerate_group_token(group_id)` | `public` | RPC, `authenticated` (DEFINER con `can_edit_event`) | RN-43. **Implementada en 0016** |
| `import_guest_groups(event_id, groups)` | `public` | RPC, `authenticated` (DEFINER con `can_edit_event`) | Importación CSV todo o nada con `source = 'csv_import'`. **Implementada en 0016** |
| `get_group_invitation(token)` | `public` | RPC, solo `service_role` | Enlace personalizado: solo los datos de su grupo. **Implementada en 0016** |
| `is_platform_admin()`, `is_org_member_strict(org)` | `private` | `SECURITY DEFINER STABLE` | Superadmin con `aal2`; membresía real sin el acceso de soporte (0017). `is_org_member`, `has_org_role`, `shares_organization`, `can_read_event`, `can_edit_event` e `is_event_owner` devuelven verdadero también para el superadmin |
| `admin_set_event_subscription(event, active, until, reference, notes)`, `admin_event_subscriptions(org)` | `public` | RPC, `authenticated` (solo superadmin `aal2`) | Suscripción unitaria por evento con historial (0018) |
| `complete_password_change()` | `public` | RPC, `authenticated` | Limpia `must_change_password` del usuario actual tras cambiar su contraseña (0018) |
| `submit_group_rsvp(token, payload, submission_id)` | `public` | RPC, solo `service_role` | Confirmación del invitado (fecha límite, capacidad, pertenencia, historial, idempotencia). **Implementada en 0019** |
| `set_group_rsvp(group_id, payload)` | `public` | RPC, `authenticated` (`can_edit_event`) | Confirmación manual del organizador, también tras la fecha límite (RN-52). **Implementada en 0019** |
| `register_invitation_open(token)`, `check_rate_limit(key, max, window_seconds)`, `purge_rate_limit_buckets()` | `public` | RPC, solo `service_role` | Aperturas (RN-71) y límite de frecuencia (ADR-015). **Implementadas en 0019** |
| `get_my_platform_role()` | `public` | RPC, `authenticated` | `{ isAdmin, mfa }` del usuario actual (0017) |
| `log_platform_access(action, org, entity, entity_id, details)` | `public` | RPC, `authenticated` (solo superadmin) | Lecturas sensibles y acciones del panel en la bitácora (0017) |
| `admin_overview()`, `admin_search_organizations(q)`, `admin_search_users(q)` | `public` | RPC, `authenticated` (solo superadmin `aal2`) | Métricas y búsquedas del panel `/admin` (0017) |
| `list_orphan_media(min_age)` | `public` | RPC, solo `service_role` | Archivos de Storage sin registrar ni publicados, para el script de limpieza (ADR-030). **Migración 0014** |
| `soft_delete_event(event_id)` | `public` | RPC, `authenticated` (verifica owner) | Eliminación lógica (S-09): no puede hacerse con UPDATE directo por la interacción de RLS con la política SELECT. **Implementada en la migración 0005** |
| `operator_search_events(query)` | `public` | RPC, `authenticated` (verifica operador) | Devuelve **solo** columnas mínimas (organización, correo del owner, evento, estado, habilitación) sin abrir RLS de lectura amplia al operador |

Las RPC `SECURITY DEFINER` fijan `set search_path = ''`, califican todos los nombres con su esquema y verifican permisos al inicio.

## 8. Decisiones de diseño (aprobadas 2026-11-03: se adoptan las recomendaciones)

| ID | Pregunta | Decisión |
|---|---|---|
| **DB-01** | ¿Crear ya tablas de `subscriptions`/`plans`? | **No.** Solo se documenta la evolución (§6.2); `event_enablements` es el punto de extensión. Evita tablas sin uso. |
| **DB-02** | ¿Cuándo puede eliminarse una organización? | Solo si **no tiene eventos** (ni eliminados pendientes de purga). |
| **DB-03** | ¿Puede un usuario crear organizaciones adicionales a la personal? | **No en el MVP**: pertenece a otras organizaciones solo por invitación (S-03). El modelo ya lo soporta para el futuro. |
| **DB-04** | Al modificar una respuesta, ¿los acompañantes se reemplazan? | **Sí**: cada envío reemplaza la lista de acompañantes del grupo (simplifica "Modificar respuesta" y el historial conserva lo anterior). |
| **DB-05** | El historial `rsvp_responses.snapshot` guarda nombres. ¿Retención? | Igual que el evento: se elimina con él (cascada y purga S-09). |
