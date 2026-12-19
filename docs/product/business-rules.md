# Reglas de negocio

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Cada regla tiene un identificador `RN-XX` que se cita desde [`functional-requirements.md`](./functional-requirements.md).
> Las referencias `D-XX` (decisiones) y `S-XX` (supuestos aprobados) remiten a [`mvp-scope.md`](./mvp-scope.md).

## 1. Cuentas y organizaciones

- **RN-01** Solo un usuario con el correo verificado puede crear eventos.
- **RN-02** (S-03) Al registrarse, se crea automáticamente una organización personal en la que el usuario es **owner**.
- **RN-03** Un usuario puede pertenecer a varias organizaciones, con un rol por organización.
- **RN-04** Roles: `owner`, `editor` y `viewer`. Permisos:

  | Acción | owner | editor | viewer |
  |---|:-:|:-:|:-:|
  | Ver eventos, invitados, confirmaciones y estadísticas | ✅ | ✅ | ✅ |
  | Crear y editar eventos, invitación, invitados e imágenes | ✅ | ✅ | ❌ |
  | Publicar o pausar un evento | ✅ | ✅ | ❌ |
  | Editar confirmaciones manualmente | ✅ | ✅ | ❌ |
  | Archivar o eliminar un evento | ✅ | ❌ | ❌ |
  | Invitar y quitar miembros o cambiar roles | ✅ | ❌ | ❌ |
  | Editar o eliminar la organización | ✅ | ❌ | ❌ |

- **RN-05** Una organización debe tener siempre al menos un owner. El último owner no puede abandonarla, degradarse ni ser removido.
- **RN-06** Las invitaciones a miembros expiran a los 7 días y solo puede aceptarlas el usuario cuyo correo coincide con el invitado.
- **RN-07** Todos los permisos se verifican en el servidor y en la base de datos (RLS). La interfaz solo oculta acciones; no es una barrera de seguridad.

## 2. Habilitación comercial

- **RN-08** (D-01) Un evento solo puede **publicarse** si el operador de plataforma lo ha **habilitado** (la habilitación es por evento). Mientras no lo esté, puede editarse y previsualizarse en borrador sin límite. La habilitación puede tener una vigencia opcional. Si el operador deshabilita un evento publicado, este pasa a `pausado`.

## 3. Eventos

- **RN-09** Tipos de evento del MVP: `boda` y `xv_anos`. El tipo se elige al crear el evento y **no puede cambiarse** después, porque determina las plantillas y las secciones sugeridas.
- **RN-10** Datos obligatorios para crear un evento: tipo, nombre interno, fecha del evento y zona horaria.
- **RN-11** (S-04) Datos obligatorios para **publicar**: plantilla seleccionada, fecha y hora del evento, al menos una ubicación y la fecha límite de confirmación si la sección de confirmación está visible.
- **RN-12** El slug público del evento es único en toda la plataforma, usa solo `a-z`, `0-9` y `-`, tiene entre 3 y 60 caracteres y **solo se puede cambiar mientras el evento está en borrador**.
- **RN-13** Estados del evento: `borrador` → `publicado` ⇄ `pausado` → `archivado`. Un evento archivado es de solo lectura y su invitación pública no está disponible.
- **RN-14** El evento se considera **realizado** cuando pasa su fecha y hora (estado derivado). La invitación sigue visible, pero el RSVP queda cerrado.
- **RN-15** Todas las fechas y horas del evento se interpretan en la zona horaria del evento y se muestran en esa zona al invitado.
- **RN-16** Eliminar un evento elimina sus invitados, confirmaciones e imágenes. Requiere confirmación explícita escribiendo el nombre del evento. (S-09) Se aplica eliminación lógica con purga definitiva a los 30 días.

## 4. Plantillas y personalización

- **RN-17** Una plantilla pertenece a uno o varios tipos de evento. Solo se muestran las compatibles con el tipo del evento.
- **RN-18** La invitación se guarda como **configuración estructurada** (tema + secciones con campos tipados). Nunca se almacena ni se renderiza HTML arbitrario del usuario.
- **RN-19** (S-07) Los textos libres se muestran como texto plano, conservando solo los saltos de línea. No hay negritas, cursivas ni enlaces en el MVP.
- **RN-20** La personalización se limita a: paleta de colores (presets y colores con contraste validado), tipografías de un catálogo cerrado, imágenes propias, textos de sección, visibilidad y orden de secciones.
- **RN-21** Cambiar de plantilla conserva el contenido de las secciones y solo cambia la presentación visual.
- **RN-22** Los cambios guardados en el editor quedan en el borrador; la invitación pública muestra la última versión publicada hasta que el organizador pulsa "Publicar cambios". (ADR-029, reemplaza S-08)

## 5. Secciones

- **RN-23** Secciones disponibles: portada, anfitriones, historia, galería, fecha, horarios, ubicación, cuenta regresiva, vestimenta, regalos y confirmación.
- **RN-24** La **portada** siempre está visible y siempre es la primera sección.
- **RN-25** Una sección oculta no se envía al navegador del invitado (ni siquiera oculta con CSS).
- **RN-26** La cuenta regresiva se calcula hacia la fecha y hora de inicio del evento. Al llegar a cero muestra un mensaje configurable ("¡Hoy es el gran día!") y después del evento se oculta o muestra un agradecimiento.
- **RN-27** (D-06) La información sensible de regalos (datos bancarios) solo se muestra en enlaces personalizados, no en el enlace genérico.

## 6. Imágenes

- **RN-28** (D-05) Formatos permitidos: JPG, PNG y WebP. El original puede pesar hasta 20 MB: se optimiza en el navegador y cada archivo guardado pesa como máximo 2 MB (ADR-030). Máximo 20 imágenes en la galería y 1 portada por evento. Cuota total de 60 MB por evento.
- **RN-29** El tipo de archivo se valida en el servidor por su contenido, no solo por la extensión.
- **RN-30** Las imágenes pertenecen a un evento. Solo los miembros owner y editor de la organización pueden subirlas o eliminarlas.
- **RN-31** Al eliminar una imagen usada en una sección, la sección deja de mostrarla (no queda una referencia rota).

## 7. Grupos e invitados

- **RN-32** Todo invitado pertenece a exactamente un **grupo**. Una invitación individual es un grupo con 1 pase.
- **RN-33** Cada grupo tiene un **número de pases** `N ≥ 1` (lugares asignados).
- **RN-34** Un grupo tiene `M` invitados **nominales** (con nombre registrado por el organizador), con `0 ≤ M ≤ N`. Debe tener al menos 1 nominal o un nombre de grupo que identifique al destinatario.
- **RN-35** Los `N − M` pases restantes son **pases libres**: el representante puede registrar acompañantes hasta completar `N`. Los acompañantes requieren nombre (S-05).
- **RN-35a** (ADR-031) Un grupo puede tener **opcionalmente** un invitado principal (máximo uno, entre los nominales).
- **RN-35b** (ADR-031) Dentro de un grupo no puede haber dos invitados con el mismo nombre (sin distinguir mayúsculas, acentos ni espacios). Entre grupos distintos se permite y se avisa; también se avisa si dos grupos tienen el mismo nombre.
- **RN-36** Nunca se pueden confirmar más asistentes que pases tiene el grupo.
- **RN-37** Si el organizador reduce los pases por debajo del número de asistentes ya confirmados, el sistema lo impide y le pide primero ajustar las confirmaciones.
- **RN-38** El nombre del grupo es visible para el invitado (por ejemplo, "Familia Hernández López"). Las notas internas del grupo nunca se muestran al invitado.
- **RN-39** Teléfono del grupo opcional, en formato internacional E.164. (S-01) Prefijo por defecto: +52.
- **RN-40** (D-03) Los invitados pueden importarse masivamente desde un archivo CSV (UTF-8) con la plantilla oficial descargable. La importación es **todo o nada**: si alguna fila es inválida, no se importa nada y se muestra el detalle de los errores por fila. Las filas se validan con las mismas reglas que la captura manual (RN-32 a RN-39) y respetan el límite de pases por evento.

## 8. Enlaces

- **RN-41** Cada evento tiene un **enlace público genérico** basado en su slug.
- **RN-42** Cada grupo tiene un **enlace personalizado** con un token aleatorio de al menos 128 bits de entropía, no derivado de datos del grupo y no secuencial.
- **RN-43** El organizador puede **regenerar** el token de un grupo. El enlace anterior deja de funcionar de inmediato y las confirmaciones existentes se conservan.
- **RN-44** Un enlace personalizado solo expone los datos de su grupo: nombre del grupo, invitados nominales, pases y estado de confirmación. Nunca expone otros grupos ni estadísticas del evento.
- **RN-45** Los enlaces de eventos `borrador` o `archivado` no muestran la invitación. Los de un evento `pausado` muestran un mensaje neutro ("Invitación no disponible por el momento").
- **RN-46** Las páginas de enlaces personalizados no deben ser indexables (`noindex`). (S-10) El enlace genérico tampoco se indexa.

## 9. Confirmación de asistencia (RSVP)

- **RN-47** Estados de un invitado: `pendiente`, `confirmado` y `no_asiste`.
- **RN-48** El estado del grupo se deriva de sus integrantes:
  - `sin_respuesta`: nadie ha respondido.
  - `parcial`: algunos nominales respondieron y otros siguen pendientes.
  - `respondido`: todos los nominales respondieron (los pases libres sin usar cuentan como no utilizados).
- **RN-49** El representante del grupo puede confirmar a cada nominal por separado y registrar acompañantes en los pases libres.
- **RN-50** También hay una acción rápida "Nadie de nuestro grupo podrá asistir", que marca a todos los nominales como `no_asiste`.
- **RN-51** (D-02) El invitado puede modificar su respuesta tantas veces como quiera **hasta la fecha límite**. Queda registrado quién la cambió y cuándo.
- **RN-52** Después de la fecha límite el formulario se cierra para los invitados. Los organizadores (owner o editor) pueden seguir registrando o corrigiendo confirmaciones manualmente.
- **RN-53** Cada confirmación guarda: fecha y hora, origen (`invitado`, `organizador` o `rsvp_abierto`) y, si es un cambio de organizador, el usuario que lo hizo.
- **RN-54** (S-06) Campos opcionales configurables por evento: mensaje para los anfitriones y restricciones alimentarias por asistente.

## 10. Fecha límite de confirmación

- **RN-55** La fecha límite es una fecha y hora en la zona horaria del evento y debe ser **anterior** al inicio del evento.
- **RN-56** El organizador puede ampliarla o reducirla en cualquier momento. Si la reduce a una fecha ya pasada, el RSVP se cierra de inmediato (con advertencia previa).
- **RN-57** La invitación muestra la fecha límite de forma visible en la sección de confirmación.

## 11. RSVP abierto (enlace genérico)

- **RN-58** El RSVP abierto está **desactivado por defecto** y lo activa por evento un owner o editor.
- **RN-59** Una respuesta de RSVP abierto pide: nombre completo, número de asistentes (con un máximo configurable, 1 por defecto), teléfono opcional y asistencia sí/no.
- **RN-60** Las respuestas de RSVP abierto quedan en estado `por_revisar` y **no cuentan** en los totales de confirmados hasta que un organizador las **aprueba**. Al aprobarse se convierten en un grupo con sus invitados. También pueden **rechazarse**.
- **RN-61** El RSVP abierto respeta la fecha límite del evento.
- **RN-62** El formulario público tiene protección anti-abuso: campo trampa (honeypot), límite de envíos por IP y por evento y, si se aprueba la dependencia, un captcha invisible.

## 12. QR y WhatsApp

- **RN-63** Se puede generar un QR del enlace genérico y uno por cada enlace personalizado. El QR solo codifica la URL; no codifica datos personales.
- **RN-64** Si se regenera el token de un grupo, su QR anterior queda inválido.
- **RN-64a** (MP+4) El grupo con al menos una persona confirmada ve su **pase de acceso** (QR) en su enlace personal. El QR del pase no abre la invitación. Regenerar el enlace del grupo invalida también el pase.
- **RN-64b** (MP+4) La entrada se registra por **número de personas**, en una o varias partes, y se puede deshacer. Nunca se superan los pases del grupo.
- **RN-64c** (MP+4) Los grupos sin confirmar, los que dijeron que no y quienes llegan con más personas de las confirmadas pueden entrar hasta el límite de sus pases; el sistema avisa y decide quien está en la puerta.
- **RN-65** Compartir por WhatsApp abre un enlace `wa.me` con un mensaje prellenado. **No hay envío automático**: el organizador pulsa "enviar" en WhatsApp.
- **RN-66** El mensaje usa una plantilla de texto editable por evento con variables cerradas: `{grupo}`, `{pases}`, `{enlace}`, `{evento}` y `{fecha_limite}`.
- **RN-67** Si el grupo tiene teléfono, el enlace se dirige a ese número. Si no, se abre el selector de contactos de WhatsApp.
- **RN-68** El organizador puede marcar un grupo como "enviado" (marca manual). Al pulsar el botón de WhatsApp se marca automáticamente como enviado, sin garantía de entrega real.
- **RN-68a** (MP+3) Se sugiere **recordar** a los grupos con invitación enviada que no han respondido o respondieron en parte. Después de un recordatorio, el grupo descansa 3 días.
- **RN-68b** (MP+3) El **aviso de cambio** es para los grupos con invitación enviada, excepto los que respondieron que nadie asistirá. Hay un aviso vigente a la vez; uno nuevo reinicia la lista. El texto del aviso incluye `{cambio}` además de `{enlace}`.

## 13. Estadísticas

- **RN-69** Las estadísticas se calculan en **pases y personas**, no en grupos, salvo en los indicadores que digan explícitamente "grupos".
- **RN-70** Las respuestas de RSVP abierto `por_revisar` se muestran por separado y no suman a los totales.
- **RN-71** Una "apertura" de invitación se registra cuando un enlace personalizado se carga por primera vez (y se actualiza la fecha de la última visita). Las visitas de miembros autenticados en vista previa no cuentan.
