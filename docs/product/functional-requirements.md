# Requerimientos funcionales del MVP

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Las reglas `RN-XX` están en [`business-rules.md`](./business-rules.md). Las decisiones `D-XX` y los supuestos `S-XX` están en [`mvp-scope.md`](./mvp-scope.md).
> Este documento es funcional: no define tablas, rutas ni componentes. Eso corresponde a `docs/architecture/` y `docs/database/`.

## Índice

| ID | Funcionalidad |
|---|---|
| F-01 | Registro, inicio de sesión y recuperación de acceso |
| F-02 | Organizaciones y miembros |
| F-03 | Habilitación comercial por el operador de plataforma |
| F-04 | Creación y configuración de eventos |
| F-05 | Selección de plantillas |
| F-06 | Personalización de la invitación |
| F-07 | Secciones configurables |
| F-08 | Gestión de imágenes |
| F-09 | Grupos familiares e invitados |
| F-10 | Enlaces públicos y personalizados |
| F-11 | Confirmación de asistencia (individual y por grupo) |
| F-12 | Fecha límite de confirmación |
| F-13 | RSVP abierto desde el enlace genérico |
| F-14 | Generación de QR |
| F-15 | Compartir por WhatsApp |
| F-16 | Dashboard de estadísticas |

Requisitos transversales para todas las funcionalidades:

- Estados de carga, vacío, error y éxito en cada pantalla.
- Interfaz en español (S-01).
- Accesibilidad WCAG 2.1 AA como objetivo: contraste, foco visible, etiquetas en formularios y navegación con teclado.
- Diseño móvil primero, tanto en el panel como en la invitación pública.
- Validación en el servidor de todos los datos de entrada.

---

## F-01 Registro, inicio de sesión y recuperación de acceso

**Objetivo:** permitir que un organizador cree una cuenta segura y acceda al panel.

**Actor:** visitante no autenticado; organizador.

**Flujo principal (registro):**
1. El visitante abre "Crear cuenta".
2. Captura nombre, correo y contraseña, y acepta los términos y el aviso de privacidad.
3. El sistema crea la cuenta y envía un correo de verificación.
4. El usuario pulsa el enlace de verificación.
5. El sistema crea su organización personal (RN-02) y lo lleva al panel con el estado vacío "Crea tu primer evento".

**Flujo principal (inicio de sesión):** correo y contraseña → panel de la última organización usada.

**Flujo de recuperación:** "¿Olvidaste tu contraseña?" → correo con enlace → definir una contraseña nueva.

**Reglas de negocio:** RN-01, RN-02, RN-07.

**Validaciones:**
- Correo con formato válido y único en la plataforma.
- Contraseña de al menos 8 caracteres. La política exacta se definirá en `docs/security/`.
- Nombre obligatorio, de 2 a 80 caracteres.
- Aceptar los términos es obligatorio.
- Límite de intentos de inicio de sesión y de solicitudes de recuperación.

**Estados de la cuenta:** `no_verificada` → `activa`. El MVP no tiene suspensión de cuentas: el control comercial es por evento (F-03).

**Casos alternativos:**
- Correo ya registrado → mensaje genérico que no revela si la cuenta existe; se sugiere iniciar sesión o recuperar la contraseña.
- Enlace de verificación expirado → opción para reenviarlo.
- Credenciales inválidas → mensaje genérico.
- Usuario no verificado intenta entrar → pantalla "Verifica tu correo" con opción de reenvío.

**Criterios de aceptación:**
- [ ] Un usuario nuevo puede registrarse, verificar su correo y llegar al panel con una organización propia.
- [ ] Un usuario no verificado no puede crear eventos.
- [ ] La recuperación de contraseña funciona de punta a punta.
- [ ] Ningún mensaje de error revela si un correo está registrado.
- [ ] Cerrar sesión invalida la sesión en el navegador.

> Riesgo: el SMTP integrado de Supabase Free tiene límites de envío muy bajos. Para producción hará falta un SMTP propio (se evaluará en `docs/deployment/`).

---

## F-02 Organizaciones y miembros

**Objetivo:** que varias personas administren los mismos eventos con permisos diferenciados.

**Actor:** owner (gestión); editor y viewer (aceptan invitaciones).

**Flujo principal:**
1. El owner abre "Miembros" de la organización.
2. Escribe un correo y elige un rol (`editor` o `viewer`; también `owner`).
3. El sistema envía un correo con un enlace de invitación.
4. El invitado inicia sesión (o se registra) con ese correo y acepta.
5. El invitado aparece como miembro con su rol.

**Flujos adicionales:** cambiar el rol, quitar a un miembro, cancelar una invitación pendiente, abandonar la organización, renombrar la organización y cambiar de organización activa (selector).

**Reglas de negocio:** RN-03, RN-04, RN-05, RN-06, RN-07.

**Validaciones:**
- Correo válido; no se puede invitar a alguien que ya es miembro ni duplicar una invitación pendiente.
- Nombre de la organización de 2 a 80 caracteres.
- Solo un owner ejecuta estas acciones (verificado en el servidor).

**Estados:**
- Invitación: `pendiente` → `aceptada` | `cancelada` | `expirada`.
- Membresía: `activa` | `removida`.

**Casos alternativos:**
- El invitado acepta con otra cuenta (otro correo) → se rechaza con el mensaje "Esta invitación es para otro correo".
- La invitación expiró → el owner debe reenviarla.
- El último owner intenta salir o degradarse → se bloquea (RN-05).
- Un miembro removido con una sesión abierta → pierde el acceso en su siguiente petición.

**Criterios de aceptación:**
- [ ] Un owner invita a un editor y este accede a los eventos de la organización.
- [ ] Un editor no puede ver ni usar la gestión de miembros, ni siquiera llamando directamente al servidor.
- [ ] Un viewer no puede modificar datos (verificado con RLS).
- [ ] No es posible dejar una organización sin owner.
- [ ] Un usuario de la organización A no puede leer ningún dato de la organización B.

---

## F-03 Habilitación comercial por el operador de plataforma

> Decisión D-01 aprobada el 2026-11-03. **Reemplazada por ADR-032** (superadmin y planes, ver `docs/architecture/platform-admin.md`).

**Objetivo:** que solo los clientes que pagaron fuera de la plataforma puedan publicar invitaciones.

**Actor:** operador de plataforma.

**Flujo principal:**
1. El cliente se registra y crea su evento en borrador (puede editar y previsualizar sin límite).
2. Al pulsar "Publicar", si el evento no está habilitado, ve el mensaje "Para publicar, contacta a [canal de ventas]" con los datos de contacto.
3. El cliente paga directamente al equipo.
4. El operador busca el evento (por correo del owner o por slug) en un panel interno mínimo y lo marca como **habilitado**, con una nota interna (referencia del pago) y opcionalmente una fecha de vigencia.
5. El cliente ya puede publicar.

**Reglas de negocio:** RN-08.

**Validaciones:** solo usuarios con rol de plataforma `operador` acceden al panel interno. Ese rol se asigna fuera de la interfaz (base de datos o script) y nunca desde el cliente.

**Estados de habilitación del evento:** `no_habilitado` → `habilitado` → (`vencido`, si se define una vigencia).

**Casos alternativos:**
- El operador deshabilita un evento publicado → el evento pasa a `pausado` (RN-08).
- La vigencia de la habilitación vence → el evento pasa a `pausado` y el owner ve el aviso "Habilitación vencida; contáctanos".
- El cliente intenta publicar sin habilitación → la acción se rechaza en el servidor.

**Criterios de aceptación:**
- [ ] Un evento no habilitado no puede publicarse, ni siquiera llamando directamente al servidor.
- [ ] El operador puede habilitar un evento en menos de 1 minuto.
- [ ] El operador ve solo los datos mínimos (organización, owner, evento y estado), no la lista de invitados.

---

## F-04 Creación y configuración de eventos

> **Actualización ADR-032 (2026-11-05):** los eventos los crea **solo el superadmin** (alta de cliente o "Agregar evento" en `/admin`, o el asistente en modo soporte). El owner y el editor configuran los eventos existentes; el flujo de creación descrito abajo aplica al superadmin.

**Objetivo:** crear un evento y definir sus datos generales.

**Actor:** superadmin (crear); owner, editor (configurar).

**Flujo principal:**
1. El organizador pulsa "Nuevo evento".
2. Elige el tipo: **Boda** o **XV años**.
3. Captura el nombre interno (por ejemplo, "Boda Mariana y Luis"), la fecha y hora de inicio y la zona horaria (precargada con la del navegador).
4. El sistema propone un slug a partir del nombre, editable mientras el evento esté en borrador.
5. Se crea el evento en `borrador` con las secciones predeterminadas del tipo y se dirige al paso "Elegir plantilla" (F-05).

**Configuración general (editable después):** nombre interno, fecha y hora, zona horaria, slug (solo en borrador), fecha límite de RSVP (F-12), RSVP abierto (F-13) y plantilla del mensaje de WhatsApp (F-15).

**Acciones de ciclo de vida:** publicar, pausar, reanudar, archivar y eliminar.

**Reglas de negocio:** RN-08 a RN-16.

**Validaciones:**
- Tipo dentro del catálogo (`boda` o `xv_anos`).
- Nombre de 3 a 100 caracteres.
- Fecha del evento posterior al momento de crearlo. Al editar se permite una fecha pasada con advertencia, para corregir errores.
- Zona horaria IANA válida.
- Slug según RN-12 y disponible (verificación en tiempo real con confirmación en el servidor).
- Para publicar se exigen los requisitos de RN-11; si faltan, se muestra una lista de verificación con lo pendiente.

**Estados:** `borrador`, `publicado`, `pausado` y `archivado`, además del estado derivado **realizado** (RN-13, RN-14).

**Casos alternativos:**
- Slug ocupado → se sugieren alternativas.
- Intento de publicar con datos incompletos → lista de verificación con enlaces a cada campo faltante.
- Cambiar la fecha del evento cuando la fecha límite queda posterior → se exige ajustar la fecha límite (RN-55).
- Archivar → confirmación; el evento queda en solo lectura.
- Eliminar → solo el owner, escribiendo el nombre del evento (RN-16).

**Criterios de aceptación:**
- [ ] Un editor crea un evento de boda y uno de XV años en la misma organización.
- [ ] El tipo no puede cambiarse una vez creado.
- [ ] El slug no puede modificarse después de publicar.
- [ ] Un evento en borrador no es accesible públicamente.
- [ ] Pausar oculta la invitación de inmediato y reanudar la restablece sin perder datos.
- [ ] La lista de eventos muestra el estado, la fecha y el progreso de confirmaciones de cada evento.

---

## F-05 Selección de plantillas

**Objetivo:** elegir el diseño base de la invitación.

**Actor:** owner, editor.

**Flujo principal:**
1. El organizador ve la galería de plantillas compatibles con el tipo de evento (RN-17).
2. Cada plantilla muestra una miniatura y una vista previa a pantalla completa con contenido de ejemplo.
3. Elige una plantilla → se aplica al evento.
4. Puede cambiarla en cualquier momento sin perder contenido (RN-21).

**Reglas de negocio:** RN-17, RN-18, RN-21.

**Validaciones:** la plantilla existe, está activa y es compatible con el tipo del evento (verificado en el servidor).

**Estados de una plantilla (catálogo interno):** `activa` | `retirada`. Una plantilla retirada no se ofrece a eventos nuevos, pero los eventos que ya la usan la conservan.

**Casos alternativos:**
- Vista previa con el contenido real del evento cuando ya hay contenido capturado.
- El organizador cambia de plantilla en un evento publicado → advertencia: "El cambio será visible para tus invitados de inmediato".

**Criterios de aceptación:**
- [ ] Un evento de XV años solo ve plantillas compatibles con XV años.
- [ ] Cambiar de plantilla conserva todos los textos e imágenes.
- [ ] Las plantillas son código versionado del repositorio, no HTML guardado en la base de datos.
- [ ] (S-02) Hay al menos 2 plantillas por tipo de evento.

---

## F-06 Personalización de la invitación

**Objetivo:** adaptar la estética y el contenido sin un editor libre.

**Actor:** owner, editor.

**Flujo principal:**
1. El organizador abre el editor de invitación, con un panel de opciones y una vista previa (en celular, panel y vista previa alternan mediante pestañas).
2. Ajusta el **tema**: paleta (preset o colores personalizados) y tipografías (títulos y texto) del catálogo.
3. Gestiona las **secciones**: activar u ocultar, reordenar (excepto la portada) y editar el contenido (F-07).
4. Guarda; la vista previa refleja los cambios.
5. Puede abrir una **vista previa completa** en una pestaña nueva, visible solo para miembros autenticados de la organización, también en borrador.

**Reglas de negocio:** RN-18 a RN-22, RN-24, RN-25.

**Validaciones:**
- Colores en formato hexadecimal válido; advertencia cuando el contraste texto/fondo no cumple 4.5:1.
- Tipografías solo del catálogo.
- Orden de secciones: lista válida y sin duplicados; la portada es la primera.
- Toda la configuración se valida en el servidor con un esquema tipado antes de guardarse.

**Estados:** cambios `sin_guardar` → `guardando` → `guardado` | `error`. Se avisa al intentar salir con cambios sin guardar.

**Casos alternativos:**
- Dos miembros editan a la vez → se rechaza el guardado con versión obsoleta y se avisa que recargue (control optimista, ADR-029).
- Error al guardar → se conservan los cambios locales y se ofrece reintentar.

**Criterios de aceptación:**
- [ ] El organizador cambia la paleta y la tipografía y ve el resultado en la vista previa.
- [ ] Ocultar una sección la retira por completo de la invitación pública (RN-25).
- [ ] Reordenar secciones se refleja en la invitación pública.
- [ ] Ningún campo admite HTML o scripts; el contenido se muestra escapado.
- [ ] La vista previa de un borrador no es accesible sin sesión.

---

## F-07 Secciones configurables

**Objetivo:** que cada sección tenga campos estructurados adecuados para boda y XV años.

**Actor:** owner y editor (configuran); invitado (visualiza).

**Flujo principal:** en el editor (F-06), cada sección tiene su formulario. Al guardar, el contenido se valida contra el esquema de esa sección.

**Catálogo de secciones y campos propuestos:**

| Sección | Campos (obligatorio \*) | Notas boda / XV |
|---|---|---|
| **Portada** | Título\* (por ejemplo, "Mariana & Luis" o "Mis XV años · Sofía"), subtítulo, imagen de portada, frase | Siempre visible y primera |
| **Anfitriones** | Lista de personas o grupos: rol (por ejemplo, "Padres de la novia" o "Padrinos de velación"), nombres\* | Boda: novios, padres y padrinos. XV: quinceañera, padres y padrinos |
| **Historia** | Título, texto (hasta 2000 caracteres), hitos opcionales (fecha + texto, máximo 10) | Boda: "Nuestra historia". XV: "Sobre mí" |
| **Galería** | Imágenes seleccionadas (F-08) con texto alternativo y orden | Máximo según RN-28 |
| **Fecha** | Toma la fecha del evento; texto complementario opcional; botón "Agregar a mi calendario" (UX-04) | Sin duplicar el dato de F-04. El `.ics` incluye título de portada, inicio, zona horaria, primera ubicación y enlace general; **nunca datos del grupo** |
| **Horarios** | Lista de actividades: hora\*, título\* (por ejemplo, "Ceremonia religiosa"), descripción y ubicación asociada opcional | Máximo 15 actividades |
| **Ubicación** | Una o más ubicaciones: nombre\*, dirección\*, enlace de Google Maps y/o Waze, indicaciones | Sin mapa embebido en el MVP (S-11) |
| **Cuenta regresiva** | Mensaje al llegar a cero, mensaje posterior al evento | Calculada (RN-26) |
| **Vestimenta** | Código (catálogo: formal, etiqueta, cóctel, casual elegante y otro), descripción, colores sugeridos o a evitar | |
| **Regalos** | Mesas de regalos (nombre + URL), datos bancarios (titular, banco, CLABE o cuenta), texto para "lluvia de sobres" | Datos bancarios sujetos a RN-27 / D-06 |
| **Confirmación** | Texto introductorio; usa la fecha límite (F-12) y el formulario (F-11) | Si está oculta, no hay RSVP |

**Reglas de negocio:** RN-23 a RN-27.

**Validaciones:**
- Longitudes máximas por campo (se definirán en el esquema).
- URLs solo `https://`; enlaces de ubicación solo de dominios de Google Maps o Waze (S-11).
- CLABE: 18 dígitos con dígito verificador válido (si el mercado es México, S-01).
- Las horas de los horarios se interpretan en la zona horaria del evento.

**Estados por sección:** `visible` | `oculta`; `completa` | `incompleta` (para indicar en el editor qué secciones visibles carecen de datos obligatorios).

**Casos alternativos:**
- Sección visible pero incompleta → se muestra una advertencia en el editor y la lista de verificación de publicación la señala (no bloquea, salvo los requisitos de RN-11).
- Ubicación sin enlace de mapas → se muestra solo la dirección.
- Sección de confirmación oculta → la invitación no ofrece RSVP; los organizadores pueden registrar respuestas manualmente.

**Criterios de aceptación:**
- [ ] Las 11 secciones se pueden configurar, ocultar y (salvo la portada) reordenar.
- [ ] Un evento de XV años muestra textos sugeridos propios de XV años, y una boda los de boda.
- [ ] La cuenta regresiva muestra días, horas y minutos correctos en la zona horaria del evento.
- [ ] Los botones de ubicación abren Google Maps o Waze en el celular.
- [ ] Los datos bancarios respetan la regla de visibilidad aprobada.

---

## F-08 Gestión de imágenes

**Objetivo:** subir y administrar las imágenes del evento.

**Actor:** owner, editor.

**Flujo principal:**
1. Desde la portada, la galería u otra sección, el organizador pulsa "Subir imágenes".
2. Selecciona uno o varios archivos.
3. El sistema valida el tipo y el tamaño, muestra el progreso y guarda las imágenes en la biblioteca del evento.
4. El organizador asigna imágenes a secciones, edita el texto alternativo y reordena.
5. Puede eliminar imágenes de la biblioteca.

**Reglas de negocio:** RN-28 a RN-31.

**Validaciones:**
- Tipo real (por contenido) JPG, PNG o WebP; original ≤ 20 MB, archivo optimizado ≤ 2 MB (RN-28, ADR-030).
- Máximo 20 imágenes en la galería + 1 portada; cuota de 60 MB por evento (RN-28).
- Texto alternativo de hasta 150 caracteres (recomendado y, si falta, se sugiere completarlo).

**Estados por imagen:** `subiendo` → `disponible` | `error`; `en_uso` | `sin_uso`.

**Casos alternativos:**
- Archivo demasiado grande o de formato no permitido → error por archivo; los demás continúan.
- Cuota alcanzada → se bloquean nuevas subidas con un mensaje claro.
- Falla de red → se puede reintentar ese archivo.
- Eliminar una imagen en uso → confirmación indicando en qué secciones aparece.

**Criterios de aceptación:**
- [ ] No es posible subir un archivo no permitido, aunque se renombre la extensión.
- [ ] Un usuario de otra organización no puede leer, sobrescribir ni eliminar imágenes ajenas mediante Storage.
- [ ] Las imágenes de la invitación pública se sirven optimizadas para móvil.
- [ ] Eliminar una imagen no deja referencias rotas.

---

## F-09 Grupos familiares e invitados

**Objetivo:** registrar quién está invitado, cómo se agrupa y cuántos pases tiene cada grupo.

**Actor:** owner y editor (gestión); viewer (consulta).

**Flujo principal (alta de grupo):**
1. El organizador abre "Invitados" del evento → "Nuevo grupo".
2. Captura el nombre del grupo\* (por ejemplo, "Familia Hernández López"), los pases\* (N), el teléfono (opcional), una etiqueta o lado (opcional, por ejemplo, "Novia", "Novio" o "Amigos") y notas internas.
3. Agrega invitados nominales: nombre\* y la marca "es niño/a" (opcional, S-12).
4. Guarda → el grupo recibe su token y enlace personalizado (F-10).

**Flujos adicionales:** editar un grupo o invitado, mover un invitado a otro grupo, eliminar un invitado o grupo, buscar por nombre, filtrar (estado RSVP, etiqueta, enviado / no enviado, abierto / no abierto) y exportar a CSV (S-13).

**Flujo de importación CSV (D-03):**
1. El organizador pulsa "Importar" y descarga la plantilla CSV (columnas propuestas: grupo, pases, teléfono, etiqueta, invitado; una fila por invitado nominal, y las filas con el mismo nombre de grupo se agrupan). El formato exacto de columnas se definirá en `docs/database/`.
2. Sube el archivo (máximo 1 MB y 1000 filas).
3. El sistema valida en el servidor y muestra una **vista previa**: grupos e invitados a crear y errores por fila (por ejemplo, "Fila 12: pases menor que invitados del grupo").
4. Si no hay errores, el organizador confirma y la importación se aplica de forma atómica (RN-40).
5. Se muestra el resumen: "Se crearon 85 grupos y 212 invitados".

Casos alternativos de importación: archivo sin el encabezado esperado o con una codificación no UTF-8 → error general con enlace a la plantilla; un grupo del CSV con el mismo nombre que uno existente → advertencia en la vista previa (se crea como grupo nuevo; no se fusiona); superar el límite de pases del evento → error y no se importa nada.

**Reglas de negocio:** RN-32 a RN-40.

**Validaciones:**
- Nombre del grupo de 2 a 100 caracteres; nombre del invitado de 2 a 100 caracteres.
- Pases: entero de 1 a 20 (S-14), ≥ número de nominales y ≥ asistentes confirmados (RN-37).
- Teléfono en E.164 válido si se captura.
- Advertencia (no bloqueo) ante nombres de grupo duplicados.
- Máximo 1000 pases por evento (S-14).

**Estados:**
- Grupo: estado RSVP derivado (RN-48); `enviado` | `no_enviado`; `abierto` | `no_abierto`.
- Invitado: `pendiente` | `confirmado` | `no_asiste`.

**Casos alternativos:**
- Eliminar un grupo con confirmaciones → confirmación explícita; su enlace deja de funcionar.
- Reducir pases por debajo de los confirmados → se bloquea (RN-37).
- Eliminar un invitado nominal confirmado → se avisa de que los totales cambiarán.
- Lista vacía → estado vacío con la acción "Agrega tu primer grupo".

**Criterios de aceptación:**
- [ ] El organizador crea un grupo de 4 pases con 2 nominales.
- [ ] No se pueden registrar más nominales que pases.
- [ ] La búsqueda y los filtros funcionan con 500 o más invitados sin degradar la experiencia.
- [ ] Un viewer ve la lista, pero no puede editarla.
- [ ] Las notas internas nunca aparecen en la invitación pública.

---

## F-10 Enlaces públicos y personalizados

**Objetivo:** dar acceso a la invitación de forma genérica o identificando al grupo.

**Actor:** organizador (obtiene y copia los enlaces); invitado o visitante (abre).

**Flujo principal:**
1. En la configuración del evento, el organizador copia el **enlace genérico**.
2. En la lista de invitados, cada grupo tiene "Copiar enlace", "QR" (F-14) y "WhatsApp" (F-15).
3. El invitado abre su enlace personalizado → la invitación muestra un saludo con el nombre de su grupo y los pases ("Familia Hernández López · 4 pases"), y la sección de confirmación ya tiene precargados a sus integrantes.
4. El sistema registra la apertura (RN-71).

**Flujo adicional:** "Regenerar enlace" de un grupo (RN-43).

**Reglas de negocio:** RN-41 a RN-46, RN-71.

**Validaciones:**
- El token existe, pertenece a un evento `publicado` y el grupo no fue eliminado.
- Las peticiones con tokens inválidos reciben una respuesta genérica (sin distinguir entre "no existe" y "evento pausado" de un modo que permita enumerar tokens) y tienen límite de frecuencia.

**Estados del enlace:** `activo` | `revocado` (tras regenerarse o eliminarse el grupo). Según el estado del evento: disponible, no disponible (pausado) o inexistente (borrador o archivado).

**Casos alternativos:**
- Token inválido o revocado → página amable: "Este enlace no es válido. Contacta a los anfitriones."
- Evento pausado → mensaje neutro (RN-45).
- Evento realizado → invitación visible y RSVP cerrado con un mensaje de agradecimiento.
- Un miembro autenticado abre un enlace personalizado → se registra como vista previa y no cuenta como apertura.

**Criterios de aceptación:**
- [ ] Cada grupo tiene un enlace único e impredecible.
- [ ] Regenerar un enlace invalida el anterior de inmediato.
- [ ] Un enlace personalizado no permite ver ni modificar datos de otro grupo.
- [ ] Las páginas personalizadas incluyen `noindex`.
- [ ] La invitación pública carga en ≤ 2,5 s (LCP) en un móvil con 4G.

---

## F-11 Confirmación de asistencia (individual y por grupo)

**Objetivo:** que el representante de un grupo confirme quién asistirá, persona por persona, dentro de los pases asignados.

**Actor:** representante de grupo (invitado); owner o editor (confirmación manual).

**Flujo principal (invitado):**
1. En la sección de confirmación, el invitado ve la lista de nominales de su grupo y los pases libres disponibles.
2. Para cada nominal elige **Asistirá** o **No asistirá**.
3. Si hay pases libres, puede pulsar "Agregar acompañante" y capturar un nombre, hasta completar N (RN-35).
4. Opcionalmente escribe un mensaje o restricciones alimentarias (S-06).
5. Pulsa "Enviar confirmación" → el sistema valida en el servidor y guarda.
6. Ve una pantalla de éxito con el resumen ("Confirmaste 3 de 4 pases") y la opción "Modificar respuesta" mientras no venza la fecha límite.

**Flujo rápido:** "Nadie de nuestro grupo podrá asistir" → confirmación → todos `no_asiste` (RN-50).

**Grupo individual (1 pase, 1 nominal):** la interfaz se simplifica a "¿Asistirás?" con Sí o No.

**Flujo del organizador:** desde la ficha del grupo, el organizador marca manualmente el estado de cada invitado y agrega acompañantes (por ejemplo, cuando le confirmaron por teléfono). Esto también es posible después de la fecha límite (RN-52).

**Reglas de negocio:** RN-47 a RN-54.

**Validaciones (en el servidor):**
- Token válido y evento publicado.
- Fecha límite no vencida (salvo para el organizador).
- Asistentes confirmados (nominales confirmados + acompañantes) ≤ N.
- Nombre del acompañante de 2 a 100 caracteres.
- Al enviar, todos los nominales deben tener respuesta (asiste o no asiste).
- Mensaje de hasta 500 caracteres. Protección anti-abuso (límite de frecuencia por token e IP).

**Estados:** invitado (`pendiente`, `confirmado` o `no_asiste`); grupo (`sin_respuesta`, `parcial` o `respondido`); formulario (`editando`, `enviando`, `enviado` o `error`).

**Casos alternativos:**
- Fecha límite vencida → el formulario se reemplaza por "El periodo de confirmación terminó el {fecha}. Contacta a los anfitriones." y se muestra la respuesta registrada, si existe.
- Se intenta exceder los pases (por manipulación del cliente) → el servidor lo rechaza.
- Dos personas del mismo grupo confirman casi a la vez → prevalece la última; ambos cambios quedan registrados en el historial (RN-51, RN-53).
- Falla de red → los datos capturados se conservan para reintentar.
- Sección de confirmación oculta → no hay formulario.

**Criterios de aceptación:**
- [ ] Un grupo de 4 pases con 2 nominales puede confirmar a los 2 y agregar 2 acompañantes, pero no un tercero.
- [ ] Un invitado puede cambiar su respuesta antes de la fecha límite y no después.
- [ ] El organizador puede corregir respuestas después de la fecha límite.
- [ ] Cada cambio guarda la fecha, la hora y el origen.
- [ ] La confirmación completa de un grupo de 4 personas se hace en ≤ 60 s en un celular.

---

## F-12 Fecha límite de confirmación

**Objetivo:** cerrar el RSVP en una fecha definida para planear el evento.

**Actor:** owner, editor.

**Flujo principal:**
1. En la configuración del evento, el organizador define la fecha y hora límite (zona del evento).
2. La invitación muestra "Confirma antes del {fecha}".
3. Al vencer, el RSVP se cierra automáticamente para los invitados y el RSVP abierto.

**Reglas de negocio:** RN-52, RN-55, RN-56, RN-57, RN-61.

**Validaciones:** fecha y hora válidas, anteriores al inicio del evento y obligatorias para publicar si la sección de confirmación está visible (RN-11). El cierre se evalúa en el servidor con la hora del servidor, no del dispositivo.

**Estados del RSVP del evento:** `abierto` | `cerrado` (derivado de la fecha límite y del estado del evento).

**Casos alternativos:**
- Ampliar la fecha después del vencimiento → el RSVP se reabre.
- Reducirla a una fecha pasada → advertencia y cierre inmediato.
- Cambiar la fecha del evento a una anterior a la fecha límite → se exige corregir la fecha límite.

**Criterios de aceptación:**
- [ ] Un envío recibido un segundo después del vencimiento se rechaza en el servidor.
- [ ] La fecha se muestra correctamente en la zona horaria del evento, aunque el invitado esté en otra.
- [ ] Ampliar la fecha límite reabre el formulario sin intervención adicional.

---

## F-13 RSVP abierto desde el enlace genérico

**Objetivo:** permitir, si el organizador lo desea, que personas sin enlace personalizado soliciten confirmar, bajo control del organizador.

**Actor:** visitante público; owner o editor (revisión).

**Flujo principal:**
1. El organizador activa el "RSVP abierto" y define el máximo de asistentes por respuesta (1 por defecto).
2. El visitante abre el enlace genérico y, en la sección de confirmación, captura su nombre, el número de asistentes, el teléfono (opcional) y si asistirá.
3. El sistema guarda la respuesta como `por_revisar` y muestra "Recibimos tu respuesta; los anfitriones la revisarán".
4. El organizador ve las respuestas por revisar (con un contador en el dashboard) y las **aprueba** (se crea un grupo con N = asistentes y sus invitados confirmados) o las **rechaza**.

**Reglas de negocio:** RN-58 a RN-62, RN-70.

**Validaciones:** campo trampa vacío; límite de envíos por IP y por evento; número de asistentes entre 1 y el máximo configurado; nombre de 2 a 100 caracteres; teléfono E.164 opcional; fecha límite vigente.

**Estados de la respuesta:** `por_revisar` → `aprobada` | `rechazada`.

**Casos alternativos:**
- RSVP abierto desactivado → el enlace genérico solo muestra la invitación (y, en la sección de confirmación, el texto "Usa el enlace personal que recibiste").
- Posible duplicado de un invitado existente → al revisar, se sugiere vincular la respuesta a un grupo existente en lugar de crear uno nuevo (S-15).
- Abuso detectado (límite de frecuencia) → mensaje genérico de "intenta más tarde".

**Criterios de aceptación:**
- [ ] Con el RSVP abierto desactivado, el servidor rechaza cualquier envío al endpoint público.
- [ ] Las respuestas por revisar no suman a los confirmados.
- [ ] Aprobar crea un grupo con sus invitados confirmados.
- [ ] Un bot que llena el campo trampa no genera registros.

---

## F-14 Generación de QR

**Objetivo:** llevar a los invitados a la invitación desde material impreso.

**Actor:** owner, editor.

**Flujo principal:**
1. El organizador pulsa "QR" en el enlace genérico o en un grupo.
2. Ve el QR en pantalla con la opción "Descargar PNG". SVG queda fuera del MVP.
3. Lo usa en invitaciones impresas o para mostrarlo en pantalla.

**Reglas de negocio:** RN-63, RN-64.

**Validaciones:** el QR se genera a partir de la URL vigente del enlace; tamaño mínimo legible (por ejemplo, 512 px) con margen de silencio.

**Estados:** no aplica (se genera bajo demanda). Un QR de un enlace revocado deja de funcionar al escanearse.

**Casos alternativos:**
- Descarga masiva de QR de todos los grupos → fuera del MVP (D-04).
- Evento no publicado → se permite generar el QR, con el aviso de que no funcionará hasta publicar.

**Criterios de aceptación:**
- [ ] Al escanear el QR de un grupo con la cámara de un celular, se abre su invitación personalizada.
- [ ] Después de regenerar el token, el QR anterior ya no abre la invitación.
- [ ] El QR no contiene datos personales, solo la URL.

> El check-in en el evento mediante QR quedó **fuera del MVP** y se implementó en MVP+ (MP+4): ver RN-64a a RN-64c y ADR-039.

---

## F-15 Compartir por WhatsApp

**Objetivo:** enviar la invitación personalizada por WhatsApp con el mínimo esfuerzo.

**Actor:** owner, editor.

**Flujo principal:**
1. El organizador edita (una vez por evento) la plantilla del mensaje con variables (RN-66). El sistema propone un texto predeterminado según el tipo de evento.
2. En la lista de invitados pulsa el botón de WhatsApp de un grupo.
3. Se abre WhatsApp (app o web) con el mensaje prellenado, dirigido al teléfono del grupo si existe (RN-67).
4. El organizador pulsa "Enviar" en WhatsApp.
5. El grupo queda marcado como `enviado` (RN-68).

**Flujo adicional:** compartir el enlace genérico por WhatsApp (sin destinatario). El filtro "No enviados" ayuda a ir grupo por grupo.

**Reglas de negocio:** RN-65 a RN-68.

**Validaciones:** plantilla de hasta 1000 caracteres; solo variables del catálogo; debe incluir `{enlace}` (validación en el servidor). El texto se codifica para URL.

**Estados del grupo:** `no_enviado` | `enviado` (manual o al pulsar el botón; se puede desmarcar).

**Casos alternativos:**
- Grupo sin teléfono → se abre WhatsApp sin destinatario para elegir el contacto.
- Teléfono inválido → el botón muestra el error y ofrece editar el grupo.
- Dispositivo sin WhatsApp → se abre WhatsApp Web.

**Criterios de aceptación:**
- [ ] El mensaje prellenado contiene el nombre del grupo, los pases y su enlace correcto.
- [ ] En un celular con WhatsApp instalado, el botón abre la conversación con el número del grupo.
- [ ] No se usa la API de WhatsApp Business ni ningún envío automático.

---

## F-16 Dashboard de estadísticas

**Objetivo:** conocer en tiempo real el estado de las confirmaciones.

**Actor:** owner, editor, viewer.

**Flujo principal:** el organizador abre el evento → "Resumen" muestra:

| Indicador | Definición |
|---|---|
| Pases asignados | Suma de N de todos los grupos |
| Personas confirmadas | Nominales `confirmado` + acompañantes |
| Personas que no asisten | Nominales `no_asiste` |
| Pendientes | Nominales `pendiente` |
| Pases libres sin usar | En grupos `respondido` |
| % de respuesta | Grupos `respondido` / total de grupos |
| Grupos por estado | `sin_respuesta` / `parcial` / `respondido` |
| Envío | Grupos enviados / no enviados |
| Aperturas | Grupos que abrieron / no abrieron su enlace |
| RSVP abierto | Respuestas por revisar (por separado) |
| Desglose por etiqueta | Por ejemplo, Novia, Novio o Amigos |
| Niños/as confirmados | Invitados marcados como niño/a (S-12) |
| Actividad reciente | Últimas 10 confirmaciones o cambios |
| Días para la fecha límite y para el evento | |

Cada indicador permite navegar a la lista de invitados ya filtrada.

**Reglas de negocio:** RN-69, RN-70, RN-71.

**Validaciones:** solo miembros de la organización; los datos se calculan en el servidor y respetan RLS.

**Estados:** cargando; vacío (sin invitados → llamada a la acción "Agrega invitados"); con datos; error.

**Casos alternativos:**
- Evento sin sección de confirmación → el dashboard muestra solo envíos y aperturas, más las confirmaciones manuales.
- Evento con 0 grupos → estado vacío.

**Criterios de aceptación:**
- [ ] Los totales coinciden con la suma de la lista de invitados (prueba automatizada).
- [ ] Una nueva confirmación se refleja al recargar el dashboard. Sin tiempo real por websocket en el MVP (S-16).
- [ ] Un viewer puede ver el dashboard.
- [ ] Las respuestas por revisar no alteran los totales.
