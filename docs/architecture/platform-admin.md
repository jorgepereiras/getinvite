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

## 4. Suscripción unitaria por evento (cobro externo)

> **Actualización 2026-11-05 (decisión del usuario):** las suscripciones son **por evento**, no por organización. Reemplaza el catálogo de planes (SA-02 y SA-04 originales). Implementado en la migración `20261105150001_client_provisioning.sql` (0018).

- **Modelo:** `event_enablements` (habilitación, `enabled_until` y referencia de pago por evento) + `event_subscription_history` (activó, renovó, canceló; vigencia, referencia, notas, autor; solo lectura para el superadmin).
- **Gestión:** RPC `admin_set_event_subscription(event, activa, vigencia, referencia, notas)` (solo superadmin `aal2`) desde el detalle de la organización en `/admin`.
- **Vigencia:** hasta el final del día elegido en la zona horaria del evento; por defecto **30 días después del evento** (SA-03).
- **Reglas** (en la base, ya existentes):
  - publicar exige suscripción activa y vigente (requisito `enablement` del trigger de publicación);
  - al cancelar o vencer, el evento publicado se pausa (`enablement_after_update`) y la invitación pública deja de estar disponible (`private.public_event_payload`);
  - borradores, edición y vista previa siguen libres.
- Sin límites distintos por evento: rigen los generales (20 pases por grupo, 1000 por evento, 60 MB de fotos).

## 5. Alta de clientes con usuario y contraseña

> **Actualización 2026-11-05 (decisión del usuario):** el superadmin entrega **usuario y contraseña**. Reemplaza el enlace de invitación copiable (`generateLink`).

1. En `/admin/clients/new` el superadmin captura el nombre y el correo del cliente, el nombre de la organización (opcional) y el evento: tipo, nombre, fecha, hora, zona y enlace (opcional, si no se genera del nombre). Opcionalmente activa la suscripción con vigencia y referencia de pago.
2. El servidor (`createClientAccount`, módulo `src/lib/supabase/admin.ts` con la clave secreta):
   - genera una **contraseña temporal** (16 caracteres sin ambiguos, ~85 bits, p. ej. `Kp7v-Rt3m-Wq9x-Hb4n`);
   - crea el usuario con el correo **confirmado**, sin enviar correos;
   - el trigger `handle_new_user` crea su organización con el cliente como owner;
   - marca `profiles.must_change_password`;
   - crea el evento con la sesión del superadmin. **No queda como miembro**; la operación queda en la bitácora.
3. El panel muestra las credenciales **una sola vez**, con "Copiar mensaje" y "Enviar por WhatsApp". No se guardan.
4. Al entrar, `requireUser` envía al cliente a `/reset-password?inicial=1` hasta que cree su propia contraseña (`complete_password_change`).
5. **Si el cliente olvida la contraseña:** "Nueva contraseña temporal" en el detalle de la organización. Nunca para superadmins.
6. **Si falla la creación del evento:** se revierte el alta (organización y usuario).

**Solo el superadmin crea eventos:** política `events_insert` = `is_platform_admin()`. El cliente no ve "Nuevo evento", `/app/[org]/events/new` le responde 404 y la acción `createEvent` lo rechaza. El superadmin crea eventos desde `/admin` ("Agregar evento") o con el asistente en modo soporte.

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

**Alta de clientes y suscripción por evento — implementada (2026-11-05)**, migración 0018: `/admin/clients/new`, credenciales temporales con cambio obligatorio, "Agregar evento" y suscripción por evento (activar, renovar, cancelar, historial) en el detalle de la organización, "Nueva contraseña temporal" por miembro.

Pendiente: suspender organizaciones (SA-05), bloquear/eliminar usuarios, otorgar superadmin desde el panel, F-02 (invitaciones de miembros).

## 9. Decisiones (aprobadas 2026-11-05 con la recomendación)

| ID | Pregunta | Recomendación |
|---|---|---|
| SA-01 | ¿MFA obligatoria para el superadmin? | **Sí** (TOTP) |
| SA-02 | ~~¿Planes iniciales y sus límites?~~ | **Reemplazada (2026-11-05):** suscripción unitaria por evento, sin paquetes ni límites propios |
| SA-03 | Al vencer el plan, ¿qué pasa con las invitaciones publicadas? | Siguen visibles hasta **30 días después de la fecha del evento**; no se pueden publicar ni crear eventos nuevos |
| SA-04 | ¿Se retira la habilitación por evento (D-01)? | **No (2026-11-05):** se conserva y se convierte en la suscripción por evento (vigencia + referencia + historial) |
| SA-05 | ¿Suspender una organización qué bloquea? | Panel en solo lectura para sus miembros e invitaciones públicas no disponibles |
| SA-06 | ¿El modo soporte puede **modificar** o solo leer? | Leer y modificar (acceso total decidido), siempre auditado |
