# Administración de invitados (F-09, F-10)

> Iteración de invitados (2026-11-05). Decisión: ADR-031. Migración `20261105090001_guests_module.sql` (0016).

## 1. Modelo

| Concepto | Implementación |
|---|---|
| **Grupo** (familia o invitación individual) | `guest_groups`: nombre visible para el invitado, **pases** (1–20), teléfono E.164, etiqueta, notas internas (privadas), token del enlace, origen (`manual`/`csv_import`/`open_rsvp`), envío y aperturas |
| **Invitados individuales** | `guests` con `kind = 'named'` (registrados por el organizador): nombre, niño/a, estado RSVP |
| **Invitado principal** | `guests.is_primary`: **opcional**, máximo uno por grupo (índice único parcial) y solo nominales. Se cambia con `set_primary_guest` (quita el anterior y marca el nuevo en una transacción). Si se elimina, el grupo queda sin principal |
| **Acompañantes permitidos** | Pases − invitados registrados (RN-35). El límite de acompañantes **se define con los pases**: un grupo de 4 pases con 2 nominales permite 2 acompañantes, que el invitado registrará al confirmar (iteración RSVP) |
| **Restricciones de acceso** | Organizadores: RLS por evento (`can_read_event` / `can_edit_event`), privilegios por columna, DAL filtrando por evento verificado. Invitados: solo por el token de su grupo (`get_group_invitation`, `service_role`), que devuelve únicamente su grupo |
| **Estado de la invitación** | Por invitado: pendiente / confirmado / no asiste. Por grupo (derivado, vista `guest_group_summary`): sin respuesta / parcial / respondió; además enviado y abierto |

Límites (S-14): 20 pases por grupo y 1000 por evento (triggers `enforce_group_passes` y `enforce_group_capacity`). Nominales ≤ pases; asistentes ≤ pases; no se reducen pases por debajo de nominales o confirmados (RN-37).

## 2. Funcionalidades y rutas

| Ruta | Rol | Qué hace |
|---|---|---|
| `/app/[org]/events/[event]/guests` | todos (viewer: solo lectura) | Totales (grupos, pases, nominales, confirmados, no asisten, pendientes), búsqueda por grupo, invitado o etiqueta **sin acentos ni mayúsculas**, filtros con conteo (sin respuesta, parciales, respondieron, por enviar, sin abrir, etiqueta), "Cargar más" de 50 en 50, copiar enlace |
| `…/guests/new` | owner/editor | Alta de grupo con invitados iniciales (uno por renglón) |
| `…/guests/[groupId]` | todos (viewer: solo lectura) | Editar datos y pases; agregar, corregir, marcar niño/a, principal, mover y eliminar invitados; copiar y regenerar enlace; eliminar grupo |
| `…/guests/import` | owner/editor | Importación CSV con vista previa |
| `…/guests/export` | owner/editor (también con el evento archivado) | Exportación CSV de invitados y confirmaciones (S-13, §5b) |

Un grupo de otro evento u organización responde 404 (la consulta filtra por el evento verificado y RLS lo repite).

**Búsqueda y filtros en el cliente:** el evento admite como máximo 1000 pases, así que grupos e invitados (≤ 1000 filas cada uno) se cargan en una sola consulta y se filtran al instante con `useDeferredValue`. No se necesita paginación en servidor.

## 3. Nombres duplicados y correcciones

**Comparación:** sin mayúsculas, acentos ni espacios extra ("José  PÉREZ" = "jose perez"). Misma regla en la app (`domain/names.ts`, `nameKey`) y en la base (`private.normalize_person_name`).

| Caso | Regla | Dónde |
|---|---|---|
| Mismo nombre **en el mismo grupo** | **Bloqueado** ("Ya hay alguien con ese nombre en este grupo. Si son dos personas, distínguelas, p. ej. “(hijo)”") | Trigger `guests_unique_name` (+ zod y CSV antes) |
| Mismo nombre **en otro grupo** del evento | **Permitido** (homónimos), con aviso en el detalle del invitado: "También hay alguien con este nombre en “Familia López”" | App |
| Mismo **nombre de grupo** | Permitido, con aviso y enlace al otro grupo | App |
| CSV: grupo con el mismo nombre que uno existente | Se crea como grupo nuevo (no se fusiona) y se advierte | Vista previa |
| CSV: invitado repetido dentro de un grupo del archivo | Error de fila | Vista previa |

**Correcciones:**
- **Nombre o niño/a:** se editan en el mismo registro; se conservan su respuesta, su grupo y el enlace del grupo.
- **Invitado en el grupo equivocado:** "Mover" (`move_guest`) a otro grupo del mismo evento; conserva su respuesta, deja de ser principal y vuelve a validar capacidad y duplicados en el grupo destino.
- **Persona duplicada en dos grupos:** el aviso de homónimo ayuda a detectarla; se elimina de uno.
- **Pases mal capturados:** se editan; no pueden quedar por debajo de los invitados o confirmados.
- **Enlace comprometido o enviado por error:** "Regenerar enlace" (RN-43); el anterior deja de funcionar de inmediato.

## 4. Enlace personalizado

- Token de 24 caracteres base64url (144 bits) generado en PostgreSQL (ADR-012) al crear el grupo; no editable por clientes.
- URL: `{NEXT_PUBLIC_SITE_URL}/i/{token}`. Copiar (portapapeles, con respaldo para copiar a mano) y regenerar con confirmación.
- `get_group_invitation(token)` (solo `service_role`) devuelve la instantánea publicada + `{ group: { name, passes }, guests: [...] }` **solo de ese grupo**, sin teléfono, etiqueta ni notas internas. Token inválido, revocado, de evento no publicado o deshabilitado → `null`; pausado → `{ unavailable: "paused" }`.
- **La página `/i/[token]`** (saludo, RSVP, registro de aperturas, límite de frecuencia) se implementa en la iteración de RSVP.

## 5. Importación CSV (D-03, RN-40, ADR-014)

**Formato** (plantilla descargable en la pantalla; UTF-8, separador `,` o `;`, encabezados sin importar mayúsculas/acentos):

| Columna | Obligatoria | Valores |
|---|---|---|
| `grupo` | Sí | 2–100 caracteres. Filas con el mismo grupo forman un grupo |
| `pases` | Sí | 1–20; igual en todas las filas del grupo |
| `invitado` | No | 2–100. Vacío = fila que declara un grupo sin nominales |
| `nino` (`niño`) | No | `sí`/`x`/`1` o vacío |
| `principal` | No | `sí` en máximo una fila por grupo |
| `telefono` (`teléfono`) | No | 10 dígitos (México) o con `+código`; se normaliza a E.164 |
| `etiqueta` | No | ≤ 40; si se repite en el grupo debe coincidir |

**Flujo:** subir (≤ 1 MB, ≤ 1000 filas) → el servidor valida con `parseGuestCsv` (`papaparse`) y muestra **errores por fila** (número de fila del archivo) o el resumen y avisos → "Importar" vuelve a validar el archivo en el servidor y llama a `import_guest_groups` (**todo o nada**; `source = 'csv_import'`). Un archivo que no es UTF-8 se rechaza con instrucciones para Excel.

La Server Action recibe el archivo, por eso `experimental.serverActions.bodySizeLimit = "2mb"` (excepción documentada en ADR-020).

## 5b. Exportación CSV (S-13)

- **Ruta:** `GET …/guests/export` (Route Handler). Requiere sesión y rol **owner o editor**. Viewer, sin sesión u otra organización → 404. Se permite con el evento archivado (es una lectura). En modo soporte se audita `support.export_guests`.
- **Formato:** UTF-8 con BOM (para Excel), separador `,`, una fila por invitado (nominal o acompañante). Un grupo sin invitados ocupa una fila con "Invitado" vacío. Columnas: Grupo, Etiqueta, Teléfono, Pases, Invitado, Tipo, Niño/a, Principal, Estado, Restricciones alimentarias, Respondió el, Respondido por, Enviado, Abierto, Mensaje del grupo (último mensaje con texto del historial). Fechas en la zona del evento, con formato `AAAA-MM-DD HH:mm`.
- **Privacidad:** no incluye enlaces personales (son credenciales) ni notas internas. Respuesta con `Cache-Control: private, no-store`.
- **Inyección de fórmulas:** se antepone `'` a las celdas que empiezan con `=`, `@`, tabulador o retorno, y a las que empiezan con `+` o `-`, salvo números y teléfonos (`escapeFormulae` de `papaparse`, sin dependencias nuevas).
- **Código:** `src/features/guests/domain/csv-export.ts` (puro, con pruebas) y `getGuestExport` en `src/features/guests/data.ts` (el historial de mensajes se lee en páginas de 1000).
- No sirve para reimportar: los acompañantes entrarían como invitados nominales.

## 6. Pruebas

- Unitarias (`src/features/guests/domain/domain.test.ts`, 15): normalización de nombres, homónimos, teléfono E.164, CSV (plantilla, `;`/BOM, errores por fila, principal único, límites, avisos, UTF-8).
- Integración (`src/test/guests.integration.test.ts`, 21, Supabase real): aislamiento entre organizaciones, eventos y roles; columnas protegidas; capacidad (nominales, reducción de pases, 1–20, 1000 por evento); duplicados; corrección; mover; principal; token por grupo (solo su grupo, solo `service_role`, regenerar invalida, tokens inválidos); importación atómica.
- PGlite (`supabase/migrations` completas): 149 verificaciones, 41 nuevas de 0016.
- E2E (`e2e/guests.spec.ts`): alta, validación, duplicados, principal, corrección, capacidad, copiar/regenerar enlace, homónimos, búsqueda y filtros, importación con errores y correcta, UTF-8, eliminar grupo, aislamiento (404) y móvil.
- Exportación CSV: 6 pruebas unitarias en `csv-export.test.ts` (columnas, grupo sin invitados, fórmulas, comillas y saltos de línea, nombre de archivo) y E2E (descarga, encabezados, contenido sin enlaces, 404 con otra organización y sin sesión).

## 7. Pendiente (otras iteraciones)

- Página `/i/[token]`, RSVP, registro de aperturas y rate limiting (F-10/F-11).
- ~~Marcar como enviado / WhatsApp (F-15), QR (F-14)~~: hechos en la iteración de distribución. Exportar CSV (S-13): **implementado** (§5b).
