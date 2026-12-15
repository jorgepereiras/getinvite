# Alcance del MVP

> Estado: **Aprobado v1.0 — 2026-11-03**

## 1. Decisiones ya tomadas (2026-11-03)

| Tema | Decisión |
|---|---|
| Cobro | Sin pagos en la plataforma. El cliente paga directamente al equipo. |
| Confirmación por grupo | Modelo **híbrido**: invitados nominales + pases libres para acompañantes, hasta N pases. |
| Enlace genérico | **Configurable por evento**: solo visualización por defecto; el RSVP abierto es opcional y sus respuestas quedan "por revisar". |
| Administradores | Varios miembros por organización con roles **owner / editor / viewer**. |
| Tipos de evento | Boda y XV años. |
| D-01 Habilitación | **Actualizada por ADR-032 (2026-11-05):** suscripción **unitaria por evento** con vigencia y referencia de pago, gestionada por el superadmin; el superadmin da de alta al cliente (usuario y contraseña temporal) y crea sus eventos. Texto original: Registro libre; edición y vista previa ilimitadas en borrador; **publicar** requiere habilitación **por evento** por un operador desde un panel interno mínimo. Deshabilitar un evento publicado lo pausa. Vigencia opcional. |
| D-02 Modificar RSVP | El invitado puede modificar su respuesta ilimitadamente hasta la fecha límite, con historial de cambios. |
| D-03 Importación CSV | **Incluida** en el MVP: CSV con plantilla descargable y vista previa de errores antes de confirmar. |
| D-04 QR masivo | **Fuera** del MVP; QR solo uno por uno. |
| D-05 Imágenes | JPG/PNG/WebP; original ≤ 20 MB, optimizado ≤ 2 MB por archivo (ADR-030, antes 5 MB), máx. 20 en galería + 1 portada, cuota 60 MB por evento. |
| D-06 Datos bancarios | Solo visibles en enlaces personalizados, nunca en el enlace genérico. |

## 2. Dentro del MVP

| ID | Funcionalidad | Prioridad |
|---|---|---|
| F-01 | Registro, inicio de sesión, verificación y recuperación de contraseña (correo + contraseña) | Must |
| F-02 | Organizaciones, miembros e invitaciones con roles | Must |
| F-03 | Habilitación comercial por evento por el operador (D-01) | Must |
| F-04 | Eventos: creación, configuración y ciclo de vida | Must |
| F-05 | Selección de plantillas (catálogo en código) | Must |
| F-06 | Personalización guiada: tema, orden y visibilidad de secciones, vista previa | Must |
| F-07 | 11 secciones configurables | Must |
| F-08 | Gestión de imágenes con límites | Must |
| F-09 | Grupos e invitados (alta, edición, búsqueda, filtros e importación CSV) | Must |
| F-10 | Enlace genérico y enlaces personalizados con token | Must |
| F-11 | RSVP individual y por grupo, con acompañantes | Must |
| F-12 | Fecha límite de confirmación | Must |
| F-13 | RSVP abierto con revisión | Should |
| F-14 | QR por enlace (descarga PNG) | Must |
| F-15 | Compartir por WhatsApp con `wa.me` y mensaje prellenado | Must |
| F-16 | Dashboard de estadísticas | Must |
| F-07 (ampliación UX-04) | "Agregar a mi calendario": archivo `.ics` del evento | Should |

## 3. Fuera del MVP (explícito)

| Excluido | Comentario |
|---|---|
| **Editor libre tipo Canva** (arrastrar y soltar, posiciones libres, capas) | Solo personalización guiada por configuración estructurada. |
| **App móvil nativa** (iOS/Android) | Web responsive; una PWA tampoco forma parte del MVP. |
| **Mesas y asientos** (seating plan) | Ni asignación de mesas ni croquis. |
| **Marketplace** (proveedores, plantillas de terceros y venta de plantillas) | |
| **Chat** (entre organizadores o con invitados) | |
| **API de WhatsApp Business** / envíos automáticos o masivos | Solo enlaces `wa.me` que el organizador envía a mano. |
| **Funciones avanzadas de IA** (generación de textos o imágenes, asistentes) | |
| Pasarela de pagos y facturación | El cobro es externo. **Las suscripciones con vigencia manual sí entran al MVP (ADR-032).** |
| Check-in con QR en la entrada del evento | **Pasa a la fase MVP+ (MP-05, 2026-12-14):** ver `docs/roadmap/mvp-plus.md`. |
| Recordatorios automáticos por correo o SMS | V1. En MVP+ solo habrá recordatorios manuales por `wa.me` (MP+3). |
| Música de fondo en la invitación | V1 (`docs/roadmap/mvp-plus.md`). |
| Mapa embebido (ver S-11) | Solo botones a Google Maps o Waze. |
| Inicio de sesión social (Google, Apple, etc.) | Ver S-18. |
| Multiidioma | Ver S-01. |
| Dominios personalizados por cliente | |
| Otros tipos de evento (bautizo, cumpleaños, corporativo) | El modelo debe permitir agregarlos después. |
| Libro de firmas o muro de mensajes público | |
| Edición colaborativa en tiempo real | |
| Descarga masiva de QR (ZIP o PDF) | Decidido en D-04. |
| Importación desde Excel (.xlsx) | Solo CSV en el MVP; Excel puede exportarse a CSV. V1. |

## 4. Decisiones pendientes

No hay decisiones pendientes. D-01 a D-06 se resolvieron el 2026-11-03 y están registradas en la sección 1.

## 5. Supuestos aprobados (2026-11-03)

| ID | Supuesto |
|---|---|
| S-01 | Interfaz solo en **español**, mercado inicial **México**: prefijo telefónico +52 por defecto, validación de CLABE y fechas en formato `es-MX`. |
| S-02 | Lanzamiento con **2 plantillas por tipo** de evento. Actualizado por UX-02: 3 plantillas (Romantic, Elegant, Celebration); Elegant sirve para ambos tipos. |
| S-03 | Al registrarse se crea una organización personal automáticamente. Un usuario puede pertenecer a varias organizaciones. |
| S-04 | Requisitos para publicar: plantilla, fecha y hora, ≥ 1 ubicación, fecha límite (si el RSVP está visible) y habilitación (D-01). |
| S-05 | Los acompañantes (pases libres) requieren nombre; no se aceptan "+1" anónimos. |
| S-06 | Campos opcionales del RSVP, activables por evento: mensaje a los anfitriones y restricciones alimentarias por asistente. |
| S-07 | Los textos libres son texto plano con saltos de línea; sin negritas ni enlaces en el MVP. |
| S-08 | ~~Los cambios de un evento publicado se ven de inmediato.~~ **Reemplazada por ADR-029 (2026-11-04):** el editor guarda un borrador y la invitación pública muestra la última versión publicada hasta pulsar "Publicar cambios". Sin historial de versiones. En ediciones simultáneas se rechaza el guardado obsoleto con aviso de conflicto. |
| S-09 | Eliminar un evento es una eliminación lógica, con purga definitiva a los 30 días. |
| S-10 | Ninguna invitación es indexable por buscadores (`noindex` también en el enlace genérico). |
| S-11 | La ubicación usa botones a Google Maps y Waze (URLs de esos dominios), sin mapa embebido. |
| S-12 | Marca opcional "niño/a" por invitado, para el conteo en el dashboard (útil para el banquete). |
| S-13 | Exportación a CSV de invitados y confirmaciones (owner y editor). |
| S-14 | Límite de 1000 pases por evento y 20 pases por grupo. |
| S-15 | Al aprobar un RSVP abierto se puede vincular a un grupo existente en lugar de crear uno nuevo. |
| S-16 | El dashboard se actualiza al recargar o navegar; sin actualizaciones en tiempo real. |
| S-17 | Retención: los datos de invitados se conservan hasta que el owner elimina el evento. La política de purga automática posterior al evento se definirá en `docs/security/`. |
| S-18 | Autenticación solo con correo y contraseña en el MVP; el inicio de sesión social queda fuera. |

## 6. Contradicciones y riesgos identificados

1. **"Registro de organizadores" frente a "el cliente nos paga directamente".** Con registro libre y sin control, cualquiera publicaría gratis. Se resuelve con D-01.
2. **"Enlaces públicos" frente a "no publicar información privada de invitados".** El enlace genérico nunca muestra datos de invitados; los datos bancarios se tratan en D-06.
3. **"Confirmación individual" frente a "por grupo".** Se unifican: toda invitación es un grupo (RN-32) y un grupo de 1 pase se presenta como invitación individual.
4. **Supabase Free:** 1 GB de Storage, base de datos de 500 MB, el proyecto se pausa tras 7 días sin actividad y el SMTP integrado tiene un límite muy bajo. Para clientes reales hará falta SMTP propio y, probablemente, un plan de pago. Se documentará en `docs/deployment/`.
5. **Protección anti-abuso del RSVP abierto:** un captcha invisible (por ejemplo, Cloudflare Turnstile) sería una dependencia externa nueva. Se justificará y se consultará en la iteración de seguridad. **Estado (2026-12-14):** la confirmación abierta se implementó sin captcha (campo trampa, límites de frecuencia, tope de solicitudes y revisión manual); ver `docs/architecture/rsvp.md` §7.4.
6. **WhatsApp:** marcar un grupo como "enviado" al pulsar el botón no garantiza el envío real; el indicador es orientativo.
7. **Zona horaria:** invitados en el extranjero (bodas destino) podrían confundirse; por eso las horas siempre se muestran en la zona del evento, indicándola.

## 7. Fase MVP+ (2026-12-14)

Este MVP sigue vigente; lo que se acordó después de él está en **`docs/roadmap/mvp-plus.md`**. Resumen:
- **MVP+:** imágenes por sección; secciones nuevas (personas importantes, hospedaje, video, Instagram, etc.); comunicación por `wa.me`; pase digital y check-in con sesión de owner o editor; paquetes asignados por el superadmin; lista de avance en el editor.
- **V1:** álbum colaborativo (almacenamiento externo a Supabase, solo con enlace personal), música, `.xlsx`, check-in sin conexión.
- **Descartado:** aviso por correo al organizador y teléfonos públicos de los anfitriones.
