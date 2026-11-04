# Superadministrador de plataforma, planes y aprovisionamiento

> Estado: **APROBADO (2026-11-05)**, incluidas las decisiones SA-01 a SA-06 con la recomendación. Se implementa en tres iteraciones (§8).
> Decisiones del usuario (2026-11-05): superadmin con **acceso total**; **planes con vigencia manual** (cobro externo, sin pasarela); alta de clientes con **enlace de invitación copiable**; se implementa **antes de RSVP**.
> Cambia decisiones aprobadas: D-01 (habilitación por evento → planes), F-03 (operador mínimo → superadmin) y el punto "suscripciones fuera del MVP" de `mvp-scope.md`. Registrado como ADR-032.

## 1. Estado actual (revisión)

| Elemento | Estado |
|---|---|
| `platform_operators` + `private.is_platform_operator()` | ✅ Existe (0002); asignación solo por SQL |
| Políticas de `event_enablements` para el operador | ✅ Solo base de datos |
| Prefijo `/operator` protegido en `proxy.ts` | ⚠️ Reservado, sin página |
| `operator_search_events` | ❌ Diseñada, no implementada |
| Invitaciones de miembros (F-02) | ❌ Tabla `organization_invitations` sin acciones, pantallas ni `accept_organization_invitation` |
| Planes / suscripciones | ❌ Fuera del MVP hasta ahora |

## 2. Rol de superadministrador

- **Asignación:** tabla `platform_operators` (se conserva el nombre; se documenta como superadmin). El **primer** superadmin se asigna con un script SQL documentado; los siguientes, desde el panel por otro superadmin. No se puede quitar al último superadmin.
- **MFA obligatoria (propuesta):** `private.is_platform_admin()` devuelve verdadero solo si el usuario está en la tabla **y** su sesión es `aal2` (TOTP de Supabase Auth, incluido en el plan gratuito). Sin MFA, el superadmin se comporta como usuario normal. Motivo: el rol ve datos personales y bancarios de todos los clientes.
- **Acceso total mediante RLS (sin duplicar políticas):** los auxiliares centrales se amplían:
  - `private.is_org_member(org)` y `private.has_org_role(org, roles)` → verdaderos también para el superadmin.
  - Con eso, **todas** las políticas existentes (eventos, secciones, invitados, cuentas bancarias, Storage) le dan acceso de owner, incluidos datos privados, sin escribir políticas nuevas por tabla.
  - Los privilegios por columna y los triggers (capacidad, inmutables, último owner) siguen aplicando.
- **Modo soporte en el panel normal:** el superadmin puede abrir cualquier organización en `/app/[orgId]` con un banner fijo "Modo soporte · estás viendo la organización X". La DAL (`getOrganizationAccess`) devuelve un acceso virtual `owner` con `isPlatformAdmin: true`.
- **Bitácora de auditoría** (`platform_audit_log`, solo inserción):
  - **Escrituras:** trigger en las tablas de negocio que registra actor, tabla, id, operación y organización cuando el actor es superadmin y no es miembro de esa organización.
  - **Lecturas sensibles:** el servidor registra al abrir una organización en modo soporte, la lista de invitados y las cuentas bancarias.
  - Visible en el panel; nadie puede editarla ni borrarla (sin `GRANT` de UPDATE/DELETE).

## 3. Panel `/admin` (reemplaza el `/operator` reservado)

| Sección | Funciones |
|---|---|
| **Inicio** | Métricas globales: organizaciones, usuarios, eventos por estado, planes activos, **planes por vencer (30 días)**, uso de Storage del plan Supabase |
| **Organizaciones** | Buscar (nombre, correo del owner, slug de evento); crear organización para un cliente (§5); detalle: miembros, invitaciones, plan e historial, eventos; renombrar; **suspender/reactivar**; "Abrir en modo soporte" |
| **Usuarios** | Buscar por correo/nombre; organizaciones y roles; generar enlace de acceso (invitación o restablecer contraseña); **bloquear/desbloquear** (ban de Supabase Auth); eliminar (solo sin ser último owner); otorgar/quitar superadmin |
| **Planes** | Catálogo editable (§4): crear, editar, activar/archivar |
| **Suscripciones** | Asignar/renovar/cancelar el plan de una organización con referencia de pago y vigencia; historial |
| **Bitácora** | Filtros por superadmin, organización, fecha y acción |

Interfaz utilitaria (excepción de estilo ya aprobada para P-20), responsive.

**Clave secreta:** las operaciones de Auth (crear usuario, generar enlaces, bloquear, listar usuarios) requieren la API administrativa. Se crea `src/lib/supabase/admin.ts` (`server-only`), permitido por la regla de ESLint **solo** desde `src/features/platform-admin/**`; cada acción vuelve a verificar `requirePlatformAdmin()` (sesión + tabla + `aal2`) antes de usarla.

## 4. Planes y suscripciones (cobro externo)

```
plans                      organization_subscriptions (historial)
- id (text, p. ej. 'boda')  - id, organization_id
- name                      - plan_id
- description               - starts_at, ends_at (vigencia)
- max_active_events         - status: active | cancelled  (vencida = ends_at pasado, calculado)
- max_passes_per_event      - payment_reference, notes (privadas)
- max_media_mb_per_event    - created_by, created_at
- is_active (archivable)
```

- **Catálogo editable desde el panel** (sin planes fijos en código). Ejemplo inicial a confirmar: *Evento único* (1 evento activo, 300 pases), *Planner* (10 eventos activos, 1000 pases).
- **Reglas** (en la base, no solo en la app):
  - **Publicar** requiere suscripción vigente y no superar `max_active_events` (eventos publicados o pausados).
  - Los pases del evento no superan `max_passes_per_event` (además del tope técnico de 1000).
  - **Borradores, edición y vista previa siguen siendo libres** (como D-01).
- **Vencimiento sin tareas programadas:** la disponibilidad pública (`private.public_event_payload`) consulta la vigencia al leer; no hace falta cron.
- **Reemplazo de D-01:** la habilitación por evento (`event_enablements`) se retira; los eventos ya habilitados se migran a una suscripción equivalente. *(Alternativa: conservarla como excepción manual por evento.)*

## 5. Alta de clientes con enlace copiable (sin correo transaccional)

1. El superadmin captura: correo, nombre, nombre de la organización y, opcionalmente, el plan.
2. El servidor llama a `auth.admin.generateLink({ type: "invite", email, data: { full_name, organization_name } })`:
   - crea el usuario **sin enviar correo** y devuelve un enlace de un solo uso y con vigencia;
   - el trigger existente `handle_new_user` crea la organización con el usuario como owner;
   - se asigna el plan.
3. El panel muestra el enlace con "Copiar" y "Enviar por WhatsApp". El cliente lo abre, entra por `/auth/confirm` (flujo `token_hash` ya existente) y define su contraseña en una pantalla nueva "Crea tu contraseña".
4. Enlace vencido → "Generar nuevo enlace" (mismo flujo con `type: "recovery"` si el usuario ya existe).
5. Cuando se configure el correo (AP-02), el mismo flujo podrá enviarlo automáticamente.

## 6. Invitaciones de miembros (F-02, ya aprobada)

Se implementa completa porque el superadmin también la usa:
- **Invitar:** el owner (o el superadmin) invita por correo y rol a la organización.
- **Enlace:** token aleatorio con hash en la base y vigencia de 7 días; "Copiar enlace" mientras no haya correo.
- **Aceptar:** `/invitacion/[token]`: iniciar sesión o registrarse con ese correo, luego `accept_organization_invitation` (verifica correo del JWT, hash y vigencia).
- **Gestionar:** cambiar rol, quitar miembro, cancelar invitación y abandonar la organización (RN-05: nunca sin owner).

## 7. Seguridad y privacidad

| Riesgo | Mitigación |
|---|---|
| Robo de la cuenta del superadmin = acceso a todo | MFA obligatoria (`aal2`), sesión verificada en cada acción, bitácora, pocos superadmins |
| Clave secreta en más módulos | Un solo módulo `server-only`, restringido por ESLint a `platform-admin`, nunca en el cliente |
| Lectura de datos personales/bancarios sin rastro | Registro de lecturas sensibles en la bitácora |
| Escalada (un usuario se otorga superadmin) | `platform_operators` sin privilegios para clientes; solo RPC con verificación de superadmin `aal2` |
| Error del superadmin en datos de un cliente | Mismas validaciones y triggers que el owner; bitácora con la operación |
| Política de privacidad | Debe informar a los clientes que el personal de soporte puede acceder a sus datos para soporte y cumplimiento |

## 8. Propuesta de iteraciones

| Iteración | Alcance |
|---|---|
| **A. Base de superadmin** | MFA (inscripción TOTP), `is_platform_admin` con `aal2`, auxiliares RLS ampliados, bitácora, panel `/admin` (inicio, organizaciones, usuarios en lectura), modo soporte |
| **B. Planes y suscripciones** | Catálogo, asignación/renovación, reglas de publicación y límites en la base, vencimiento, migración de `event_enablements`, avisos al owner ("Tu plan vence el…") |
| **C. Aprovisionamiento e invitaciones** | Alta de cliente con enlace copiable, "Crea tu contraseña", bloquear/eliminar usuarios, otorgar superadmin, F-02 completa |

Cada iteración con migraciones validadas (PGlite + dry-run), pruebas de integración de aislamiento y E2E.

## 8.1 Estado de implementación

**Iteración A — implementada (2026-11-05)**, migración `20261105120001_platform_admin.sql` (0017):

| Pieza | Ubicación |
|---|---|
| Rol y MFA | `private.is_platform_admin()` (tabla + `aal2`); `src/lib/auth/platform.ts` (`getPlatformRole`, `requirePlatformAdmin`, `logPlatformAccess`) |
| Verificación en dos pasos | `/admin/mfa` (`features/platform-admin/components/mfa-setup.tsx`): inscripción con QR y clave manual, o código si ya hay factor |
| Acceso total | Auxiliares RLS ampliados; `getOrganizationAccess` devuelve acceso `owner` con `supportMode` para no miembros |
| Modo soporte | Botón en el detalle de la organización → bitácora `support.open` → `/app/[org]` con aviso fijo; el layout registra `support.view`; invitados, grupo y editor (cuentas bancarias) registran su lectura |
| Bitácora | `platform_audit_log` (solo inserción), trigger en 16 tablas (omite cascadas y efectos de triggers), `/admin/audit` |
| Panel | `/admin` (métricas, Storage vs. 1 GB), `/admin/organizations` (+ detalle con miembros, eventos y actividad), `/admin/users` (solo lectura), `/admin/audit` |
| Arranque | `npm run admin:grant -- correo [--revoke]` (no retira al último) |
| Pruebas | PGlite (30 verificaciones nuevas), integración real con TOTP (`src/test/platform-admin.integration.test.ts`), E2E (`e2e/admin.spec.ts`: 404 sin rol, login → MFA → búsqueda → modo soporte → bitácora) |

Pendiente para B y C: suspender organizaciones, acciones sobre usuarios (bloquear, eliminar, enlaces), otorgar superadmin desde el panel, planes y suscripciones, F-02.

## 9. Decisiones (aprobadas 2026-11-05 con la recomendación)

| ID | Pregunta | Recomendación |
|---|---|---|
| SA-01 | ¿MFA obligatoria para el superadmin? | **Sí** (TOTP) |
| SA-02 | ¿Planes iniciales y sus límites? | Catálogo editable; arrancar con *Evento único* y *Planner* (valores por confirmar) |
| SA-03 | Al vencer el plan, ¿qué pasa con las invitaciones publicadas? | Siguen visibles hasta **30 días después de la fecha del evento**; no se pueden publicar ni crear eventos nuevos |
| SA-04 | ¿Se retira la habilitación por evento (D-01)? | **Sí**, reemplazada por planes (con migración de lo existente) |
| SA-05 | ¿Suspender una organización qué bloquea? | Panel en solo lectura para sus miembros e invitaciones públicas no disponibles |
| SA-06 | ¿El modo soporte puede **modificar** o solo leer? | Leer y modificar (acceso total decidido), siempre auditado |
