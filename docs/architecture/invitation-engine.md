# Motor de invitaciones

> Estado: **Borrador v0.1 — pendiente de aprobación** · ADR-028

## 1. Piezas

```
Supabase                                   Next.js (servidor)                         Navegador
event_sections (JSON por sección)  ─┐
events.theme (JSON del tema)        ├─ private.invitation_payload ─▶ get_public_invitation (service_role)
locations / schedule / registries   │   (lista blanca de campos)    get_invitation_preview (miembros)
event_media                        ─┘                                       │
                                                           buildInvitationModel (zod, por sección)
                                                                            │
                                     registry (plantillas) + resolveTheme ─▶ InvitationRenderer ─▶ HTML
                                                                            │      (1 componente por tipo)
                                                                            └─ islas: cuenta regresiva, navegación flotante
```

| Archivo | Responsabilidad |
|---|---|
| `src/templates/schema/sections.ts` | Esquema JSON tipado y versionado de las 18 secciones; `parseSectionConfig` (valida y migra, nunca lanza) |
| `src/templates/schema/text.ts` | Primitivas de texto seguras (longitud, control, saltos de línea) y color `#RRGGBB` |
| `src/templates/schema/theme.ts` | Esquema del tema (`events.theme`), contraste WCAG y resolución a variables `--inv-*` |
| `src/templates/schema/invitation.ts` | Contrato del JSON de la base y `buildInvitationModel` (degradación por sección) |
| `src/templates/schema/links.ts` | Normaliza enlaces de video, usuario de Instagram y hashtag (ADR-037) |
| `src/templates/registry.ts` | Catálogo versionado: 3 plantillas, 13 paletas, combinaciones tipográficas y estilo |
| `src/templates/fonts.ts` | 8 familias auto-hospedadas (`next/font`, sin precarga) |
| `src/templates/renderer/*` | Renderizador y componentes de sección; `SectionBoundary` por sección |
| `src/templates/demo/demo-content.ts` | Contenido de demostración **ficticio**, solo en código |
| `src/features/public-invitation/data.ts` | Lectura pública por slug y vista previa |
| `src/lib/supabase/public-rpc.ts` | Único uso de la clave secreta (solo RPC pública; ESLint lo restringe) |

## 2. Esquema de sección

Cada sección: `{ id, type, sortOrder, isVisible, schemaVersion, config }` (fila de `event_sections`; `config` = columna `content`).

| Tipo (`type`) | Nombre | Configuración (v1) | Datos de otras tablas |
|---|---|---|---|
| `hero` | Hero / Portada | `eyebrow?`, `title?`, `subtitle?`, `phrase?` | portada (`event_media`), fecha |
| `couple_or_host` | CoupleOrHost | `title?`, `items[{role?, names}]` ≤ 12 | — |
| `intro` | Intro | `title?`, `text?` ≤ 1000 | — |
| `story` | Story | `title?`, `text?` ≤ 2000, `milestones[{date?, text}]` ≤ 10 | — |
| `countdown` | Countdown | `title?`, `zeroMessage?`, `afterMessage?` | `starts_at` |
| `event_details` | EventDetails | `title?`, `note?` | fecha, hora, zona |
| `schedule` | Schedule | `title?`, `intro?` | `event_schedule_items` |
| `location` | Location | `title?`, `intro?` | `event_locations` |
| `dress_code` | DressCode | `title?`, `code?` (catálogo), `description?`, `suggestedColors[]`, `avoidColors[]` (`#RRGGBB`) | — |
| `gallery` | Gallery | `title?` | `event_media` (galería) |
| `gift_registry` | GiftRegistry | `title?`, `intro?`, `envelopeText?` | `gift_registries` (los datos bancarios **no**, D-06) |
| `rsvp` | RSVP | `title?`, `intro?` | fecha límite |
| `important_people` | Personas importantes | `title?`, `intro?` | `event_people` (foto, nombre, rol, frase) |
| `lodging` | Hospedaje | `title?`, `intro?` | `event_lodgings` |
| `quote` | Frase | `text?` ≤ 300, `author?` | foto de fondo (`event_section_media`) |
| `social` | Instagram y hashtag | `title?`, `text?`, `instagram?` (usuario), `hashtag?` (sin #) | — |
| `video` | Video | `title?`, `text?`, `url?` (forma canónica de YouTube o Vimeo) | — |
| `footer` | Footer / Cierre | `closingMessage?`, `signature?` | — |

**Reglas:** la portada siempre es la primera y el cierre el último, ambos visibles (restricciones en la base). Una configuración vacía es válida (usa textos por defecto según boda o XV). Una sección sin contenido útil no se muestra (por ejemplo, la galería sin fotos).

**Versionado:** cada tipo tiene `current` y `migrations[v]`. Al leer, una configuración v1 se migra a la versión vigente, sin perder datos guardados. Una versión futura o inválida omite la sección. Las plantillas tienen su propio `version`, expuesto como `data-template-version`.

## 3. Seguridad

| Riesgo | Control |
|---|---|
| HTML arbitrario en la base | No existe ningún campo HTML: todo texto se renderiza como texto (React escapa). Regla de lint `react/no-danger` |
| Configuración que ejecuta código | Solo se leen claves conocidas (las demás se descartan); sin funciones ni expresiones; colores solo `#RRGGBB`; temas solo por id de catálogo |
| URLs maliciosas | Las configuraciones no contienen URLs, salvo la del video, que se reduce a un identificador de YouTube o Vimeo al leerla (ADR-037). Enlaces de hoteles: solo `https://`. Mapas/Waze: `CHECK` en la base + filtro en el modelo; mesas de regalos solo `https://`; enlaces externos con `noopener noreferrer nofollow` |
| Datos privados en la invitación | `private.invitation_payload` usa lista blanca: sin nombre interno, descripción, organización, datos bancarios ni invitados (verificado por pruebas en PGlite y Supabase real) |
| Acceso directo a la RPC pública | `get_public_invitation` solo para `service_role`; la invoca el servidor (ADR-005) |
| Borradores visibles | La RPC pública devuelve `null` salvo publicado + habilitado + no eliminado; pausado → mensaje neutro (RN-45) |

## 4. Rutas

| Ruta | Contenido | Render |
|---|---|---|
| `/e/{slug}` | Invitación pública | Parcial: shell estático + contenido por petición (ADR-016) |
| `/e/{slug}/opengraph-image` | Imagen 1200×630 con colores de la plantilla, nombres y fecha | Dinámica |
| `/e/{slug}/calendario.ics` | "Agregar a mi calendario" (UX-04): archivo iCalendar del evento publicado | Dinámica (Route Handler, `private, max-age=300`, `noindex`); 404 si no existe o está pausado |
| `/preview/{orgId}/{eventId}` | Vista previa privada (cualquier estado) | Dinámica, requiere sesión y pertenencia |
| `/plantillas`, `/plantillas/{id}` | Catálogo y demostraciones con aviso "Ejemplo con datos ficticios" | **Estáticas** (sin base de datos) |

**SEO y metadatos:** título con los nombres de la portada, descripción "Nuestra boda · fecha", URL canónica, Open Graph (`og:title`, `og:description`, `og:image`, `es_MX`) y tarjeta grande de Twitter. Las invitaciones llevan **`noindex, nofollow`** (S-10): se comparten, pero no se indexan.

## 5. Responsive y accesibilidad

- Una columna en móvil y portada a `100svh`. Las secciones ocupan todo el ancho, con fondos alternos y una columna de lectura de 640 px (960 px en ubicaciones y galería).
- Navegación flotante (Programa · Ubicación · Confirmar): aparece después de la portada; sin JavaScript queda siempre visible.
- Cuenta regresiva sin `aria-live` y con la fecha completa en `aria-label`. El reloj usa `useSyncExternalStore`, así que no hay desajustes de hidratación.
- Todas las paletas cumplen AA en texto, texto secundario y botón (prueba automática). Un acento personalizado sin contraste se ignora.

## 6. Pruebas

| Tipo | Nuevas | Cobertura |
|---|---|---|
| Unitarias | 27 | Esquemas (13 tipos, claves desconocidas, normalización, rechazos, versiones), tema (paletas, acento, contraste AA de **todas** las paletas), modelo (demos válidas, **sección inválida omitida sin romper**, duplicadas/ocultas, plantilla desconocida, URLs peligrosas), render real (`renderToStaticMarkup`): demos completas, **configuración corrupta no rompe la invitación**, contenido `<script>` escapado, RSVP cerrado por hora, secciones vacías omitidas |
| Integración (Supabase real) | 7 | 13 secciones, vista previa sin datos privados, sección inválida guardada se omite, ajeno sin vista previa, RPC pública bloqueada para `anon`/`authenticated`, borrador→null / publicado→JSON / pausado→`unavailable` |
| E2E (escritorio + móvil) | 20 | 3 demos (aviso, plantilla, título, sin scroll horizontal), catálogo, invitación publicada (contenido, sin nombre interno, enlace seguro), Open Graph + `noindex` + imagen PNG, 404 de slug inexistente y de borrador, vista previa (sin sesión → login; con sesión; evento ajeno → 404) |
| SQL local (PGlite) | 13 | Migraciones 0011–0012: orden y visibilidad fijas, JSON sin datos privados, permisos de las RPC, estados |

## 7. Pendiente (siguientes iteraciones)

- **Editor de invitaciones (F-06/F-07):** escribirá `event_sections.content` y `events.theme` validando con estos mismos esquemas.
- **Confirmación funcional (F-11)** y enlaces personales `/i/{token}`, con datos bancarios (D-06).
- **Imágenes (F-08):** el renderizador ya muestra la portada y la galería desde Storage cuando existan.
- **Combinaciones tipográficas alternativas** del catálogo UX (por ahora una por plantilla).

## 8. Agregar a mi calendario (UX-04)

> Iteración C-4 (2026-12-14). Sin dependencias: `src/features/public-invitation/domain/ics.ts` (RFC 5545, con pruebas).

- **Dónde:** botón en la sección Fecha (`/e/{slug}` e `/i/{token}`) y en la pantalla de éxito tras confirmar asistencia (solo si alguien asistirá). El motor recibe `calendarHref` por contexto; la vista previa y las demostraciones no lo muestran.
- **Contenido:** título de portada (`invitationTitle`, el mismo de los metadatos), inicio en UTC, primera ubicación (nombre y dirección), enlace general `/e/{slug}` y `UID = {slug}@{host}` (al volver a importarlo, el calendario lo actualiza). **Nunca** datos del grupo: desde el enlace personal se descarga el mismo archivo público, sin el token.
- **Fin del evento** (el modelo no tiene hora de término): 2 h después de la última actividad del programa si es posterior al inicio y dentro de 24 h; si no, inicio + 5 h.
- **Usa exactamente los mismos datos que muestra `/e/{slug}`** (`get_public_invitation`): lo que el invitado ve en la invitación es lo que llega a su calendario.

## 9. Fotos por sección (MP+1)

- Cada sección del JSON puede traer `media: { background?, photos? }`. El modelo la valida aparte (unas fotos inválidas no ocultan la sección) y la recorta al límite de la plantilla (`sectionMediaLimits`).
- Render en `renderer/section-media.tsx`: `SectionPhotos`, `SectionBackground` (velo doble para que el texto blanco cumpla AA) y `TemplateBackdrop` (ilustración del estilo en Introducción y Cierre; se apaga con los ornamentos).
- Para admitir fotos en otra sección: agregar su límite en `sectionMedia` de cada plantilla, pasar `section.media` a su componente y mostrar `extra` en `section-inspector.tsx`.
- Las fotos se guardan al momento en el borrador; los invitados las ven al publicar. Decisión: ADR-035.
