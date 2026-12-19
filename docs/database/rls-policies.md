# Políticas RLS, privilegios y funciones de acceso

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> El SQL de este documento es **diseño ilustrativo**; el definitivo se escribirá en las migraciones tras la aprobación.

## 1. Modelo de acceso en capas

| Capa | Mecanismo | Qué controla |
|---|---|---|
| 1. Privilegios de rol | `GRANT`/`REVOKE` por tabla **y por columna** | Qué columnas puede leer/escribir cada rol (`anon`, `authenticated`, `service_role`) |
| 2. RLS | Políticas por operación | Qué **filas** puede ver o modificar el usuario |
| 3. Triggers | `private.*` | Invariantes entre filas, transiciones de estado, acciones solo de owner |
| 4. Funciones | RPC `SECURITY DEFINER` acotadas | Operaciones que ningún cliente puede hacer directamente (RSVP, tokens, lectura pública) |

Roles de Supabase:
- `anon`: **sin ningún privilegio** sobre tablas, vistas ni funciones de negocio.
- `authenticated`: organizadores y operadores. Privilegios por columna + RLS.
- `service_role`: usado **solo** por `src/lib/supabase/public-rpc.ts` para ejecutar las RPC públicas (ADR-005). No se usa para consultas a tablas desde la app.

## 2. Clasificación de datos

| Clase | Ejemplos | Quién accede |
|---|---|---|
| **Público** (enlace genérico) | Contenido de secciones **visibles**, tema, plantilla, fecha/hora y zona, ubicaciones, horarios, mesas de regalos, portada y galería (ruta + alt), fecha límite, configuración de RSVP abierto | Cualquiera con el slug, solo si el evento está disponible |
| **Del grupo** (enlace personalizado) | Lo público + nombre del grupo, pases, nombres y estados de **su** grupo, acompañantes y notas alimentarias de **su** grupo, **cuentas bancarias** (D-06) | Quien tenga el token de ese grupo |
| **Privado del evento** | Nombre interno del evento, teléfonos, etiquetas, notas internas, tokens, seguimiento de envíos/aperturas, otros grupos, historial RSVP, mensajes, RSVP abierto, estadísticas | Miembros de la organización (según rol) |
| **Privado de la organización** | Miembros, correos, invitaciones de miembros | Miembros (invitaciones: owner) |
| **Privado de plataforma** | `event_enablements.reference`, operadores | Operador de plataforma |
| **Interno** | `rate_limit_buckets` | Ningún cliente |

## 3. Funciones auxiliares de RLS (`private`)

Todas: `LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''`, `EXECUTE` concedido a `authenticated` (el esquema `private` no está expuesto en la API, por lo que no son invocables por REST).

```sql
-- ¿El usuario actual es miembro de la organización?
create function private.is_org_member(p_org uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members m
                 where m.organization_id = p_org and m.user_id = (select auth.uid()));
$$;

-- ¿Tiene alguno de estos roles?
create function private.has_org_role(p_org uuid, p_roles public.org_role[]) returns boolean ...;
  -- … and m.role = any (p_roles)

-- Lectura de un evento: miembro de su organización y evento no eliminado
create function private.can_read_event(p_event uuid) returns boolean ...;
  -- exists (events e join organization_members m on m.organization_id = e.organization_id
  --         where e.id = p_event and e.deleted_at is null and m.user_id = auth.uid())

-- Edición: owner/editor, evento no eliminado y no archivado (RN-13)
create function private.can_edit_event(p_event uuid) returns boolean ...;

-- Owner del evento
create function private.is_event_owner(p_event uuid) returns boolean ...;

-- Operador de plataforma
create function private.is_platform_operator() returns boolean ...;

-- ¿Comparten alguna organización? (para ver perfiles de compañeros)
create function private.shares_organization(p_user uuid) returns boolean ...;
```

En las políticas se envuelven con `(select …)` cuando no dependen de la fila, para que el planificador las evalúe una sola vez (recomendación de rendimiento de Supabase).

## 4. Políticas por tabla

Leyenda: **S** select · **I** insert · **U** update · **D** delete. "—" = sin política (denegado). Todas las políticas son `TO authenticated` salvo indicación.

### 4.1 Identidad y organizaciones

| Tabla | S | I | U | D |
|---|---|---|---|---|
| `profiles` | `id = auth.uid() OR private.shares_organization(id)` | — (trigger) | `id = auth.uid()`; `WITH CHECK` `last_organization_id` nulo o `is_org_member(last_organization_id)` | — |
| `organizations` | `is_org_member(id)` | — (trigger de registro) | `has_org_role(id, '{owner}')` | `has_org_role(id, '{owner}')` (FK `RESTRICT` impide si tiene eventos) |
| `organization_members` | `is_org_member(organization_id)` | — (trigger / `accept_organization_invitation`) | `has_org_role(organization_id, '{owner}')` | owner, **o** `user_id = auth.uid()` (abandonar); el trigger `ensure_org_has_owner` protege RN-05 |
| `organization_invitations` | `has_org_role(organization_id, '{owner}')` | owner; `WITH CHECK status = 'pending'` | owner; `WITH CHECK status = 'revoked'` | — |
| `platform_operators` | — | — | — | — |
| `templates` | `true` (catálogo) | — | — | — |

Privilegios por columna:
- `profiles`: `SELECT (id, email, full_name, last_organization_id)`; `UPDATE (full_name, last_organization_id)`.
- `organizations`: `SELECT`; `UPDATE (name)`; `DELETE`.
- `organization_members`: `SELECT`; `UPDATE (role)`; `DELETE`.
- `organization_invitations`: `SELECT (id, organization_id, email, role, status, expires_at, created_at, created_by)` (**sin** `token_hash`); `INSERT (organization_id, email, role, token_hash)`; `UPDATE (status)`.

> Nota: el correo de un compañero de organización es visible para los demás miembros (necesario para la pantalla de miembros).

### 4.2 Eventos y configuración

| Tabla | S | I | U | D |
|---|---|---|---|---|
| `events` | `deleted_at IS NULL AND is_org_member(organization_id)` | **`is_platform_admin()`** (0018, ADR-032: solo el superadmin crea eventos; antes owner/editor) | `USING deleted_at IS NULL AND status <> 'archived' AND has_org_role(organization_id, '{owner,editor}')`; archivar solo owner (trigger); eliminación lógica solo con la RPC `soft_delete_event` (owner) | — (purga administrativa) |
| `event_enablements` | `can_read_event(event_id)` **o** `is_platform_operator()` | — (trigger) | `is_platform_operator()` | — |
| `event_sections` | `can_read_event(event_id)` | — (trigger) | `can_edit_event(event_id)` | — |
| `event_media` | `can_read_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` |
| `event_section_media` (0021) | `can_read_event(event_id)` | — (solo RPC `set_section_media`) | — | — (cascada al borrar la foto o la sección) |
| `event_subscription_history` (0018) | `is_platform_admin()` | — (RPC `admin_set_event_subscription`) | — | — (cascada) |
| `platform_audit_log` (0017) | `is_platform_admin()` | — (trigger y RPC `SECURITY DEFINER`) | — | — |
| `event_publications` (0013) | `can_read_event(event_id)` (columnas sin `payload`) | — (solo RPC `publish_invitation` / trigger) | — | — (cascada al borrar el evento) |
| `event_locations`, `event_schedule_items`, `gift_registries`, `gift_bank_accounts` | `can_read_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` |

Privilegios por columna:
- `events`: `SELECT` (todas); `INSERT`/`UPDATE` según la lista de `schema.md` §4.7. Nunca `published_at`, `archived_at`, `version`, `starts_at`, `rsvp_deadline` (calculadas por trigger).
- `event_enablements`: `SELECT (event_id, is_enabled, enabled_until, updated_at)` — **sin `reference`**; `UPDATE (is_enabled, enabled_until, reference)` (la política lo limita a operadores). El operador lee `reference` solo mediante `operator_search_events`.
- `event_sections`: `UPDATE (is_visible, sort_order, content)`.
- `event_media`: `INSERT (id, event_id, path_large, path_small, width, height, bytes, alt_text, gallery_position)`; `UPDATE (alt_text, gallery_position)`.

### 4.3 Invitados y confirmaciones

| Tabla | S | I | U | D |
|---|---|---|---|---|
| `guest_groups` | `can_read_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` | `can_edit_event(event_id)` |
| `guests` | `can_read_event(event_id)` | `can_edit_event(event_id)` `WITH CHECK kind = 'named'` | `can_edit_event(event_id)` | `can_edit_event(event_id)` |
| `rsvp_responses` | `can_read_event(event_id)` | — (funciones) | — | — |
| `open_rsvp_submissions` | `can_read_event(event_id)` | — (`submit_open_rsvp`) | — (`review_open_rsvp`) | — |
| `rate_limit_buckets` | — | — | — | — |

Privilegios por columna:
- `guest_groups`: `SELECT` (todas, incluido `access_token`: los miembros necesitan copiar el enlace); `INSERT (event_id, name, passes, phone_e164, label, internal_notes)`; `UPDATE (name, passes, phone_e164, label, internal_notes, sent_at)`.
- `guests`: `INSERT (group_id, event_id, full_name, is_child, sort_order)`; `UPDATE (full_name, is_child, sort_order, is_primary)` (`is_primary` desde 0016; un único principal por índice). `group_id` solo cambia con `move_guest`. **Sin** `rsvp_status`, `kind`, `responded_at`, `response_source`, `dietary_notes`: solo funciones.

### 4.4 Vistas
`guest_group_summary` y `event_stats` con `security_invoker = true`: heredan RLS y privilegios de las tablas base. `GRANT SELECT` a `authenticated`.

## 5. Acceso público sin cuenta (RPC)

### 5.1 Principios
1. `anon` no tiene acceso. Las RPC públicas se ejecutan como `service_role` **desde el servidor Next** (ADR-005), tras validar entrada, honeypot y rate limit con la IP real.
2. Cada RPC es `SECURITY DEFINER`, `SET search_path = ''`, y devuelve un `jsonb` construido con **lista blanca de campos**.
3. Disponibilidad: `status = 'published' AND deleted_at IS NULL AND enablement.is_enabled AND (enabled_until IS NULL OR enabled_until > now())`.
4. Ante cualquier fallo (token inexistente, revocado, evento no disponible) se devuelve el mismo resultado `null` → la app muestra el mismo mensaje genérico; solo "pausado" se distingue en el enlace genérico (RN-45), nunca en uno personalizado.

### 5.2 Contratos

**`get_public_invitation(p_slug text) → jsonb | null`**
```
{ event: { type, startsAt, timezone, rsvpDeadline, templateId, theme, isPaused },
  sections: [ { type, sortOrder, content } ]            -- solo is_visible = true
  locations: [...], schedule: [...], giftRegistries: [...],
  media: { cover: {pathLarge, pathSmall, width, height, alt} | null, gallery: [...] },
  rsvp: { open: boolean, openRsvpEnabled, maxAttendees, askMessage, askDietary } }
```
No incluye: `name` interno, `organization_id`, ids internos innecesarios, `gift_bank_accounts`, ningún dato de invitados.

**`get_group_invitation(p_token text) → jsonb | null`**
Lo anterior (sin `openRsvpEnabled`) **más**:
```
group: { name, passes },
people: [ { id, kind, fullName, rsvpStatus, isChild, dietaryNotes } ],   -- solo de este grupo
bankAccounts: [ { holderName, bankName, clabe, accountNumber, notes } ],
lastResponseAt
```
No incluye: teléfono, etiqueta, notas internas, token, contadores, mensajes previos, datos de otros grupos.

**`submit_group_rsvp(p_token text, p_payload jsonb) → jsonb`**
```
payload: { responses: [ { guestId, status: 'attending'|'declined', dietaryNotes? } ],
           companions: [ { fullName, dietaryNotes? } ],
           message? }
```
Dentro de una transacción (`private.apply_group_rsvp`):
1. Resuelve el grupo por token con `FOR UPDATE` (serializa envíos simultáneos del mismo grupo).
2. Verifica disponibilidad, sección RSVP visible y `now() <= rsvp_deadline` → si no, error `RSVP_CLOSED`.
3. Exige que **todos** los nominales del grupo tengan respuesta y que cada `guestId` pertenezca al grupo (`kind = 'named'`) → si no, `INVALID_GUESTS`.
4. Verifica `attending_nominales + companions ≤ passes` → `PASSES_EXCEEDED`.
5. Actualiza nominales; **reemplaza** los acompañantes del grupo (borra y crea); `dietary_notes` solo si el evento lo pide.
6. Inserta `rsvp_responses` con `source = 'guest'`, conteos, mensaje (si el evento lo pide) y `snapshot`.
7. Devuelve `{ attending, declined, passes }`.

**`submit_open_rsvp(p_slug text, p_payload jsonb, p_submission_id uuid) → jsonb`** (migración 0020): verifica disponibilidad, sección RSVP publicada, `open_rsvp_enabled`, fecha límite, `attendees ≤ open_rsvp_max_attendees`, un nombre por acompañante, teléfono E.164 y un tope de 300 solicitudes sin revisar por evento; reintento con el mismo id → `duplicate: true`; inserta en `open_rsvp_submissions` (`pending_review`). Devuelve solo `{ received, duplicate }`.

**`set_section_media(p_section_id uuid, p_slot text, p_media_ids uuid[]) → void`** (migración 0021): exige `can_edit_event` sobre el evento de la sección; rechaza espacios desconocidos, fotos repetidas, más de 10 (`INVALID_PAYLOAD`) y fotos de otro evento (`NOT_FOUND`); reemplaza la lista completa en una transacción.

**`register_invitation_open(p_token text) → void`**: actualiza `first_opened_at` (si nulo), `last_opened_at`, `open_count + 1`. El servidor no la llama si quien abre es miembro autenticado de la organización (RN-71).

**`check_rate_limit(p_key text, p_max int, p_window_seconds int) → boolean`**: `INSERT … ON CONFLICT DO UPDATE SET hits = hits + 1 RETURNING hits <= p_max`.

### 5.3 Garantías frente a los riesgos solicitados

| Riesgo | Garantía |
|---|---|
| Adivinar tokens | 144 bits aleatorios de `gen_random_bytes` (CSPRNG); índice único; respuesta idéntica para cualquier token inválido; rate limit por IP de intentos fallidos |
| Un invitado consulta otros grupos | No hay acceso a tablas; la RPC filtra por **su** token y la lista blanca solo incluye su grupo; `guestId` ajenos se rechazan |
| Confirmar sin cuenta de forma segura | El token es la credencial; la escritura pasa por una función transaccional que aplica fecha límite, pases y pertenencia |
| Exposición de datos personales | Teléfonos, etiquetas, notas, historial y estadísticas nunca salen por RPC públicas; datos bancarios solo por token |
| Abuso desde la clave pública | `anon` sin privilegios; RPC públicas solo ejecutables por `service_role` |

## 6. RPC para usuarios autenticados

| Función | Seguridad | Verificación inicial |
|---|---|---|
| `set_group_rsvp(group_id, payload)` | `DEFINER` | `can_edit_event` del grupo; usa `apply_group_rsvp` con `source = 'organizer'`, **sin** límite de fecha (RN-52), `submitted_by = auth.uid()` |
| `regenerate_group_token(group_id)` | `DEFINER` | `can_edit_event`; nuevo `access_token`, `token_rotated_at = now()` |
| `import_guest_groups(event_id, payload)` | **`INVOKER`** | RLS normal (inserciones de editor); todo en una transacción; `source = 'csv_import'` |
| `review_open_rsvp(submission_id, decision, target_group_id?)` | `DEFINER` | `can_edit_event`; bloquea la solicitud (`ALREADY_REVIEWED` si ya se revisó). Aprobar sin destino → crea grupo (`source = 'open_rsvp'`, `passes = attendees`, la persona como principal). Con destino del mismo evento → reconoce a la persona por nombre normalizado o la agrega, agrega acompañantes y verifica pases (`PASSES_EXCEEDED`). Siempre registra historial `source = 'open_rsvp'`. Rechazar solo cambia el estado |
| `accept_organization_invitation(token)` | `DEFINER` | `token_hash = digest(token)`, `status = 'pending'`, no expirada, `lower(auth.jwt()->>'email') = email`; crea membresía y marca aceptada |
| `operator_search_events(query)` | `DEFINER` | `is_platform_operator()`; devuelve solo organización, correo del owner, evento (id, slug, estado, fechas) y habilitación (incluida `reference`) |

## 7. Privilegios de ejecución

```sql
-- Por defecto Postgres concede EXECUTE a PUBLIC: se revoca globalmente
alter default privileges in schema public, private revoke execute on functions from public;
revoke all on all functions in schema public, private from public, anon, authenticated;

grant execute on function private.is_org_member(uuid), ... to authenticated;        -- auxiliares RLS
grant execute on function public.set_group_rsvp(uuid, jsonb), ... to authenticated; -- §6
grant execute on function public.get_public_invitation(text), ... to service_role;  -- §5
-- private.apply_group_rsvp: sin EXECUTE para nadie (solo la invocan funciones DEFINER)
```

## 8. Pruebas de aislamiento (obligatorias en la iteración de migraciones)

Escenario base: organizaciones **A** (owner A1, editor A2, viewer A3) y **B** (owner B1); operador O; evento de A con 2 grupos.

| # | Prueba | Esperado |
|---|---|---|
| 1 | Toda tabla de `public` tiene RLS activado (consulta a `pg_class`) | Ninguna sin RLS |
| 2 | B1 lee/edita/borra cualquier fila de A (cada tabla) | 0 filas / error |
| 3 | A3 (viewer) intenta insertar o actualizar en cada tabla | Denegado |
| 4 | A2 (editor) archiva o elimina el evento, gestiona miembros | Denegado |
| 5 | A2 actualiza `guests.rsvp_status`, `guest_groups.access_token`, `events.published_at` directamente | Denegado (privilegio de columna) |
| 6 | A1 publica un evento no habilitado o sin ubicación | Error del trigger |
| 7 | O lee `guest_groups` o `guests` | 0 filas |
| 8 | Miembro lee `event_enablements.reference` | Denegado |
| 9 | `anon` ejecuta `select` en cualquier tabla o cualquier RPC | Denegado |
| 10 | `get_group_invitation` con token del grupo 1 | Solo datos del grupo 1 |
| 11 | `submit_group_rsvp` con `guestId` del grupo 2 usando token del grupo 1 | `INVALID_GUESTS` |
| 12 | `submit_group_rsvp` con más asistentes que pases | `PASSES_EXCEEDED` |
| 13 | `submit_group_rsvp` tras la fecha límite | `RSVP_CLOSED`; `set_group_rsvp` del organizador sí funciona |
| 14 | `get_public_invitation` no incluye cuentas bancarias ni el nombre interno | Cumple |
| 15 | Token regenerado: el anterior devuelve `null` | Cumple |
| 16 | Último owner intenta salir o degradarse | Error |
| 17 | Reducir pases por debajo de confirmados | Error (RN-37) |
| 18 | Evento eliminado lógicamente: invisible para miembros y para RPC públicas | Cumple |

## Superadministrador (ADR-032, migración 0017)

Los auxiliares centrales (`is_org_member`, `has_org_role`, `shares_organization`, `can_read_event`, `can_edit_event`, `is_event_owner`) devuelven verdadero también cuando `private.is_platform_admin()` es verdadero (usuario en `platform_operators` **y** sesión `aal2`). Por eso todas las políticas de esta tabla conceden al superadmin el acceso de owner sin políticas adicionales. Siguen aplicando los privilegios por columna, los triggers de invariantes y las RPC con sus validaciones. Sin MFA el superadmin es un usuario normal.

