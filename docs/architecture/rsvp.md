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

- RSVP abierto desde el enlace genérico (F-13) y su pestaña "Por revisar" (P-14b). La pantalla de respuestas (§4b) y la exportación CSV (`guests.md` §5b) ya están implementadas.
- Las cuentas bancarias del enlace personal se leen en vivo (no forman parte de la instantánea publicada).
