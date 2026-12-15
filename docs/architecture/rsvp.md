# Confirmación de asistencia (F-10, F-11, F-12, F-16)

> Iteración de confirmación (2026-11-05). Migración `20261105180001_rsvp.sql` (0019). Decisiones del usuario: confirmación manual del organizador incluida (RN-52); datos bancarios en el enlace personal (D-06). ADR-033.

## 1. Flujo público (`/i/{token}`)

1. **Límite de visitas:** 120 cada 10 minutos por IP (clave HMAC). Frena la enumeración de tokens.
2. **Validación del token:** `get_group_invitation` (solo `service_role`) valida el formato y la existencia del token, que el evento esté publicado y habilitado, y que haya versión publicada.
   - Token inválido o revocado → pantalla neutra "Este enlace no es válido".
   - Evento pausado → "Invitación no disponible por el momento".
3. **Apertura:** se registra con `register_invitation_open` (RN-71: contador, primera y última visita).
4. **Contenido:** la invitación publicada con el mismo renderizador, más:
   - saludo personal ("Con cariño para {grupo} · N lugares");
   - formulario de confirmación dentro de la sección RSVP;
   - cuentas bancarias en la sección de regalos, solo si esa sección es visible (D-06). Nunca aparecen en `/e/{slug}`.
5. **Integrantes:** solo los del grupo. Nunca se exponen teléfono, etiqueta, notas internas ni otros grupos.
6. **Formulario (RN-49, RN-50):**
   - por integrante, Asistirá o No asistirá; en una invitación individual, "¿Asistirás?";
   - restricciones alimentarias por asistente y mensaje, si el evento los pide (S-06, en Ajustes → Confirmaciones);
   - acompañantes con nombre (S-05) hasta los lugares libres; el botón desaparece al llegar al límite;
   - "Nadie de nuestro grupo podrá asistir" pide confirmación.
7. **Éxito:** "¡Gracias por confirmar! Confirmaste X de N lugares" o "Gracias por avisarnos". Botón "Modificar respuesta" mientras el periodo esté abierto (D-02). Al volver, ve su respuesta precargada.
8. **Periodo cerrado:** se muestra la respuesta registrada o el aviso "El periodo de confirmación terminó…" (RN-52).

## 2. Reglas en la base (`private.apply_group_rsvp`)

Una sola regla para el invitado y el organizador:

| Regla | Implementación |
|---|---|
| Solo integrantes del grupo | Cada `guestId` debe ser nominal de ese grupo (`NOT_FOUND` en otro caso) |
| Respuesta completa | El invitado responde por **todos** los nominales; `pending` solo lo usa el organizador (`RSVP_INCOMPLETE`) |
| Capacidad | Nominales que asisten + acompañantes ≤ pases (`PASSES_EXCEEDED`); el trigger `enforce_group_capacity` lo repite |
| Fecha límite | `submit_group_rsvp`: `now() < rsvp_deadline` con la hora del servidor (`RSVP_CLOSED`); el organizador no tiene ese bloqueo (RN-52) |
| Sección visible | Sin sección RSVP publicada no se confirma (`RSVP_DISABLED`) |
| Campos opcionales | Mensaje y restricciones solo si el evento los pide (se ignoran si no) |
| Estados (RN-47) | `pending`, `attending` (confirmado), `declined` (no asistirá); se guarda `responded_at` y `response_source` |
| Acompañantes | Se reemplazan en cada envío (primero se eliminan los anteriores para no exceder pases a mitad de la transacción) |
| Historial (RN-51, RN-53) | `rsvp_responses`: fecha, origen, usuario (si fue el organizador), conteos, mensaje e instantánea |
| Concurrencia | `SELECT … FOR UPDATE` del grupo: los envíos simultáneos se serializan; gana el último y ambos quedan en el historial |
| Reintentos | `client_submission_id` (UUID generado por el formulario) con índice único por grupo: repetir el mismo envío devuelve el estado actual con `duplicate: true` sin duplicar nada |

## 3. Protección contra abuso

- **Validación en el servidor:**
  - zod en la acción `submitGuestRsvp`: tamaños y nombres;
  - la base vuelve a validar todo.
- **Campo trampa (honeypot)** `website`, invisible para personas.
- **Límite de frecuencia** (ADR-015, `check_rate_limit`, solo `service_role`):
  - por enlace e IP: 10 envíos cada 10 minutos;
  - por IP: 40 cada 10 minutos;
  - visitas a enlaces: 120 cada 10 minutos por IP;
  - la clave es un HMAC-SHA256 con `IP_HASH_SECRET`: nunca se guarda la IP;
  - si el servicio de límite falla, se permite la petición (las reglas de la base siguen aplicando) y se registra el error.
- **Respuestas genéricas:** el mismo `NOT_FOUND` para token inexistente, revocado o de evento no publicado.
- **Encabezados:** `noindex` y `Referrer-Policy: no-referrer` en `/i/` (el token no viaja como referer).
- **Limpieza:** `purge_rate_limit_buckets()` (solo `service_role`) elimina ventanas de más de un día.

## 4. Organizador

- **Ficha del grupo → "Confirmación":** "Registrar respuesta" (estado por integrante incluido Pendiente, restricciones y acompañantes). Usa `set_group_rsvp` (`can_edit_event`), también después de la fecha límite.
- **Historial:** origen, usuario y conteos. Además se muestra el último mensaje del grupo y las restricciones de cada integrante.
- **Ajustes → Confirmaciones:** casillas para pedir mensaje y restricciones alimentarias (RN-54).
- **Resumen → panel (F-16):**
  - personas confirmadas, no asisten, pendientes y pases sin usar;
  - % de grupos que respondió;
  - grupos por estado, enviados, abiertos y niños/as;
  - desglose por etiqueta y actividad reciente (10 últimas).
  - Los indicadores enlazan a la lista ya filtrada (`/guests?estado=…`).
  - Se calcula con la vista `event_stats` (respeta RLS) y una prueba de integración verifica que los totales coinciden con la suma de la lista.

## 4b. Confirmaciones (P-14, UF-A6)

- **Ruta:** `/app/[org]/events/[event]/responses`, pestaña **Confirmaciones** del evento. Todos los miembros (viewer: lectura; RLS `rsvp_responses_select` → `can_read_event`). En modo soporte se audita `support.view_responses`.
- **Contenido:** cada envío del historial `rsvp_responses`, del más reciente al más antiguo, agrupado por día en la zona del evento ("Hoy", "Ayer" o la fecha). Cada tarjeta muestra el grupo (enlace a su ficha), "confirmó X de N lugares" o "no asistirá", la hora, el mensaje y las restricciones de quienes asisten (tomadas de la **instantánea** de ese envío). Insignias: "Modificó su respuesta" (el grupo ya había respondido, D-02) y "Registrado por el equipo" o "Confirmación abierta" según el origen.
- **Filtros:** Todas · Con mensaje · Con restricciones alimentarias, con conteo. Son enlaces (`?filtro=`), así que funcionan sin JavaScript y se pueden compartir. "Ver más" amplía la lista de 50 en 50 (`?mostrar=`, máximo 2000). Los parámetros inválidos se ignoran.
- **Exportar CSV** (owner/editor): el mismo archivo de Invitados (`guests.md` §5b).
- **Estados:** vacío ("Aún no hay respuestas" + "Ir a invitados"), filtro sin resultados ("Ver todas"), carga (skeleton). Si el historial superara 10 000 envíos, se avisa y se muestran los más recientes.
- **Resumen:** la actividad reciente del panel enlaza a esta pantalla ("Ver todas").
- **Código:** `src/features/responses/` (`domain/activity.ts` puro y con pruebas; `data.ts` lee por páginas de 1000).
- La pestaña **Por revisar** (P-14b, `?tab=review`) se agregará con la confirmación abierta (F-13).

## 5. Pruebas

- **PGlite:** 35 verificaciones de 0019:
  - privacidad del enlace, D-06, validaciones y capacidad;
  - idempotencia, modificación, campos opcionales y fecha límite;
  - organizador, aperturas y límite de frecuencia.
- **Integración** (`src/test/rsvp.integration.test.ts`, Supabase real, 11):
  - permisos de `service_role`, casos límite e idempotencia;
  - **concurrencia** (envíos simultáneos distintos y el mismo envío en paralelo);
  - fecha límite, organizador, aperturas, límite de frecuencia y consistencia del panel.
- **E2E** (`e2e/rsvp.spec.ts`):
  - enlace inválido, solo su grupo y datos bancarios, validación y capacidad;
  - confirmar, modificar, invitación individual y "nadie asistirá" (móvil);
  - panel e historial, y registro manual;
  - Confirmaciones: actividad por día, insignias, filtros, parámetros manipulados, exportar, estado vacío y aislamiento.
- **Unitarias** (`src/features/responses/domain/activity.test.ts`, 5): resumen, modificaciones, restricciones de la instantánea, filtros y agrupación por día en la zona del evento.

## 6. Pendiente

- Las cuentas bancarias del enlace personal se leen en vivo (no forman parte de la instantánea publicada).
- Captcha invisible para la confirmación abierta: no se incluye por ahora (ver §7.4).

## 7. Confirmación abierta (F-13, RN-58 a RN-62, S-15)

> Iteración C-3 (2026-12-14). Migración `20261214090001_open_rsvp.sql` (0020).

### 7.1 Configuración

- **Ajustes → Confirmaciones:** casilla "Permitir confirmar desde el enlace general" (desactivada por defecto, RN-58) y "Máximo de personas por respuesta" (1–10, por defecto 1).
- Es una configuración **operativa**, no de diseño: `get_public_invitation` sobrescribe `rsvp` del JSON publicado con los valores vigentes (`openRsvpEnabled`, `maxAttendees`, `askMessage`). Se aplica de inmediato, sin "Publicar cambios", y `get_publication_state` ya no la cuenta como cambio pendiente.

### 7.2 Visitante (`/e/{slug}`)

- Con la confirmación abierta activa y el periodo vigente, la sección de confirmación muestra el formulario `OpenRsvpForm` (el motor recibe el nodo por `openRsvp`; no conoce acciones ni datos privados). Si está desactivada se mantiene "Usa el enlace personal que recibiste".
- Campos (RN-59): nombre y apellido, ¿asistirás?, cuántas personas (hasta el máximo) y **el nombre de cada acompañante** (S-05: no hay "+1" anónimos), teléfono opcional y mensaje (si el evento lo pide). Si no asiste, se guarda como una persona sin acompañantes.
- Éxito: "Recibimos tu respuesta; los anfitriones la revisarán". La respuesta **no** se presenta como confirmada.
- Reintentos con el mismo id de envío no duplican (`client_submission_id`).

### 7.3 Revisión (Confirmaciones → Por revisar, P-14b)

- La pestaña aparece si la confirmación abierta está activa o hubo solicitudes. El Resumen muestra "N respuestas por revisar" con enlace (RN-70).
- Cada tarjeta: nombre, personas, asistencia, acompañantes, teléfono, mensaje y hora; **"Parecido a"** con grupos cuyo nombre o algún invitado coincide sin acentos ni mayúsculas, o comparte nombre e inicial del apellido ("Carlos M." ~ "Carlos Méndez").
- Acciones (owner/editor; viewer solo lectura):
  - **Aprobar como grupo nuevo:** grupo con pases = asistentes, la persona como principal y sus acompañantes, todos confirmados (o "no asiste").
  - **Agregar a un grupo…** (S-15): si la persona ya figura en el grupo (mismo nombre normalizado) se actualiza su respuesta; si no, se agrega. Se agregan los acompañantes. Si no caben en los pases → "El grupo elegido no tiene lugares suficientes".
  - **Rechazar:** pide confirmación; no crea nada.
- Aprobar registra historial con `source = 'open_rsvp'`: aparece en Respuestas con la insignia "Confirmación abierta". Las solicitudes no cuentan en los totales hasta aprobarse (RN-60).
- "Revisadas recientemente" lista las 20 últimas con enlace al grupo resultante.

### 7.4 Protección contra abuso (RN-62)

| Capa | Control |
|---|---|
| Formulario | Campo trampa `website`: si llega lleno se responde "recibido" sin guardar nada |
| Servidor | zod; límite de frecuencia por IP + evento (5 cada 10 min) y por evento (60 cada 10 min), con claves HMAC (ADR-015) |
| Base | Solo `service_role` ejecuta `submit_open_rsvp`; valida todo de nuevo; tope de **300 solicitudes sin revisar** por evento (`OPEN_RSVP_LIMIT`) |
| Proceso | Nada se suma a los invitados sin aprobación del organizador |

**Captcha:** no se agrega por ahora. Sería una dependencia y un servicio externo nuevos (p. ej. Cloudflare Turnstile), y el daño posible está acotado por la revisión manual, los límites y el tope por evento. Se reconsiderará si aparece abuso real.

### 7.5 Pruebas

- **SQL local** (Postgres de Supabase en Docker, transacción revertida): configuración en vivo, validaciones, idempotencia, vinculación sin duplicar, exceso de pases, grupo nuevo, rechazo, permisos y fecha límite.
- **Integración** (`src/test/open-rsvp.integration.test.ts`, Supabase real).
- **Unitarias** (`src/features/responses/domain/review.test.ts`): nombres parecidos, sugerencias y esquema del formulario.
- **E2E** (`e2e/open-rsvp.spec.ts`): activar, enviar con validaciones, pendiente en el Resumen, aprobar, vincular con sugerencia, rechazar y desactivar con un formulario abierto.
