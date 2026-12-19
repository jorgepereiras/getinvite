# Roadmap: Fase MVP+ y V1

> Estado: **Borrador v0.1: alcance acordado el 2026-12-14, diseño detallado pendiente por iteración**
>
> Fuente: `docs/Analisis_requerimientos_invitaciones_digitales.docx` (análisis comparativo con otro sistema de invitaciones).
>
> Seguimiento visual del avance: `docs/roadmap/avance.html` (abrir en el navegador).

## 1. Contexto

El documento fuente se escribió como si el proyecto no hubiera empezado ("incorporar antes de la Iteración 1"). Cuando se revisó, el MVP aprobado (`docs/product/mvp-scope.md`) ya estaba casi construido. Por eso sus requerimientos **no reabren el MVP**: se organizan en una fase posterior, **MVP+**, y en una **V1**.

La arquitectura no cambia. El documento pide un catálogo de tipos de sección con esquemas, en vez de columnas en `events`, y eso ya existe (ADR-028: `event_sections.content` en JSON validado con zod y versionado).

## 2. Decisiones (2026-12-14)

| ID | Decisión |
|---|---|
| MP-01 | Las funcionalidades nuevas forman una **fase MVP+**, posterior al MVP original. |
| MP-02 | Los **paquetes** (Esencial / Plus / Premium) los **asigna el superadmin a mano** a cada evento. Sin cobro integrado (se mantiene ADR-032). Los precios del documento fuente son hipótesis comerciales, no requisitos. |
| MP-03 | **Fuera de MVP+:** aviso por correo al organizador cuando un invitado confirma y teléfonos o WhatsApp de los anfitriones visibles en la invitación. No se necesita proveedor de correo transaccional. |
| MP-04 | El **álbum colaborativo** se pospone a **V1**. Las fotos de los invitados se guardarán en un **almacenamiento externo a Supabase** (proveedor por decidir; candidato: Cloudflare R2). Solo se podrá subir con el **enlace personal** `/i/{token}`. Las imágenes del organizador siguen en Supabase Storage. |
| MP-05 | El **check-in con QR entra en MVP+**. El QR del pase no registra nada por sí solo: solo un miembro con **sesión iniciada** y rol **owner o editor** puede registrar entradas. Sin rol nuevo de check-in. |

## 3. Requisito previo: cerrar el MVP original

Pendientes de `docs/product/mvp-scope.md`:

1. Exportación CSV de invitados y confirmaciones (S-13).
2. Pantalla "Confirmaciones" con filtros (P-14).
3. RSVP abierto con revisión (F-13, *Should*).
4. "Agregar a mi calendario" con archivo `.ics` (UX-04, *Should*).
5. Documentación faltante: `docs/security/` y guía de despliegue completa.

## 4. Iteraciones de MVP+

| # | Iteración | Alcance | Notas técnicas preliminares |
|---|---|---|---|
| MP+1 | **Imágenes por sección** ✅ | Fotos en Introducción (fondo), Anfitriones, Historia, Vestimenta y Cierre, con límites por plantilla. Sin foto, Introducción y Cierre muestran una ilustración del estilo. Cuota: se mantiene en 60 MB por evento (decisiones del 2026-12-18). | Migración 0021, ADR-035. |
| MP+1b | **Rediseño del editor** ✅ | Contenido, Diseño y Ajustes separados; guardado automático con deshacer; pantalla completa (decisiones del 2026-12-18). | Sin migración. ADR-036. |
| MP+2 | **Secciones nuevas** ✅ | Tipo de lugar (ceremonia / recepción / otro) con foto; **personas importantes** con foto (hasta 9); **hospedaje** (hotel, dirección, teléfono, enlace de reservación, código de convenio, precio orientativo, distancia); **frase con imagen de fondo**; **Instagram y hashtag**; **video** por enlace. | Migraciones 0022 y 0023, ADR-037. Video de YouTube (`youtube-nocookie`) o Vimeo, cargado solo al tocarlo. Instagram: botón al perfil y hashtag que se copia. |
| MP+3 | **Comunicación con `wa.me`** ✅ | Plantillas por tipo de mensaje: invitación, recordatorio a pendientes y aviso de cambio. Filtro "pendientes por recordar". | Pestaña "Mensajes". Migración 0024, ADR-038. El envío sigue siendo manual desde el WhatsApp del organizador. |
| MP+4 | **Pase digital y check-in** ✅ | Ver §5. | Pantalla "Registro de entrada". Migración 0025, ADR-039. |
| MP+5 | **Paquetes gestionados por el superadmin** | Catálogo `plans` (Esencial / Plus / Premium) con límites (pases, imágenes, secciones) y funciones (check-in, etc.). El superadmin lo asigna en la suscripción del evento. El editor oculta o bloquea lo que el paquete no incluye. | Validación en servidor y base, no solo en la interfaz. Se conecta con `event_enablements` y ADR-032. |
| MP+6 | **Lista de avance en el editor** | Lista de lo que falta para completar la invitación ("Te falta: hospedaje, fotos de padrinos…"). | Sustituye al "constructor paso a paso" del documento fuente sin duplicar el editor existente. |

## 5. Check-in (MP+4), implementado

> Decisiones del 2026-12-18: se registra por número de personas; se avisa y se permite entrar a más personas de las confirmadas (hasta los pases) y a grupos sin confirmar. El diseño final está en ADR-039.

**Pase del invitado:** en `/i/{token}`, una vez confirmada la asistencia, se muestra "Tu pase de acceso" con un QR, el nombre del grupo y las personas confirmadas.

**Token de acceso:** el QR lleva un token **distinto** del token de invitación, aleatorio y no predecible. Si alguien lo lee en la puerta, no puede abrir la invitación ni ver los datos bancarios (D-06). El organizador puede regenerarlo.

**Escáner:**
- Pantalla `/app/[org]/events/[event]/checkin`, pensada para celular. Requiere sesión y rol owner o editor (MP-05).
- Lee el QR con la cámara (`getUserMedia` + `jsqr`; hoy `jsqr` es dependencia de pruebas y pasaría a producción). No se usa `BarcodeDetector` porque no está disponible en iOS Safari.
- Muestra grupo, personas autorizadas, confirmadas y que ya entraron. Permite registrar entradas parciales (N personas ahora) y deshacer un registro.
- Búsqueda manual por nombre cuando el QR no se puede leer.
- Avisos: grupo sin confirmar, cupo completo, pase de otro evento, token inválido.

**Datos:** tabla `check_ins` con RLS. Una función en la base registra la entrada bloqueando el grupo, para que dos escáneres simultáneos no superen los pases. El dashboard muestra "Ingresaron" frente a "Confirmados".

**Riesgos:**
- Requiere conexión. Los salones con mala señal pueden afectar la operación; el modo sin conexión queda para V1.
- Con la opción MP-05, la persona que escanea tiene permisos de edición sobre el evento. Si hace falta, en V1 se puede agregar un rol limitado de check-in.

## 6. V1 (después de MVP+)

| Funcionalidad | Motivo para posponer |
|---|---|
| Álbum colaborativo (MP-04) | Almacenamiento externo (dependencia y servicio nuevos, ADR pendiente), moderación y protección antiabuso. Solo con enlace personal. |
| Música por enlace de YouTube | Prioridad baja; los navegadores bloquean la reproducción automática. |
| Importación `.xlsx` | Agrega una dependencia; Excel puede exportar a CSV. |
| Check-in sin conexión | Requiere caché local y sincronización. |
| Rol limitado de check-in | Solo si la operación lo pide (ver §5). |
| Recordatorios automáticos | Requieren tareas programadas y consentimiento. |
| Descarga masiva de QR (ZIP o PDF) | Descartada en el MVP (D-04). |

## 7. Más adelante o fuera del producto

- **V2 o posterior:** API de WhatsApp Business, asistente con IA, pasarela de pagos y cobro automático de paquetes, dominios personalizados.
- **Fuera (por ahora):** aviso por correo al organizador y teléfonos públicos (MP-03), editor libre tipo Canva, app nativa, mesas y asientos, marketplace, chat, muro de mensajes, edición en tiempo real. Las invitaciones físicas se venden como servicio y no requieren software.

## 8. Riesgos generales

1. **Almacenamiento en Supabase Free (1 GB):** más imágenes por sección reducen el número de eventos que caben. Hay que planear el plan de pago antes de vender paquetes.
2. **Cambios de esquema sobre datos existentes:** las secciones nuevas requieren migraciones que creen filas en eventos ya publicados sin alterar su versión publicada (ADR-029).
3. **Almacenamiento externo (V1):** cambia la decisión "Storage = Supabase". Antes de implementarlo hay que crear un ADR y actualizar `docs/architecture/`, `docs/database/storage.md` y `docs/deployment/`.
