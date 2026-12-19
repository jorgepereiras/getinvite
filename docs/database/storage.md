# Supabase Storage

> Estado: **v1.1 — 2026-11-04** (iteración de Storage). Implementa D-05, RN-28 a RN-31, ADR-011 y ADR-030.
> Migraciones: `0006_storage` (bucket y políticas base), `0014_storage_hardening`, `0015_storage_jpeg_fallback`.

## 1. Inventario de buckets

| Bucket | Público | Contenido | Estado |
|---|---|---|---|
| `event-media` | **Sí** (lectura por URL/CDN) | Portada y galería de cada evento (imágenes ya optimizadas) | ✅ Único bucket del MVP |
| Recursos de plantillas | — | **No aplica**: las plantillas son código (ADR-007/028). Ornamentos y decoraciones son SVG en línea y CSS; las tipografías se sirven con `next/font` (autoalojadas en el build). No hay archivos que subir ni bucket que mantener. | ❌ No se crea |
| Archivos privados | — | **Ninguno en el MVP.** Los datos bancarios viven en `gift_bank_accounts` (RLS, D-06); el CSV de invitados se procesa sin guardarse. Si en el futuro hiciera falta (p. ej. comprobantes), se creará un bucket **privado** con URLs firmadas de corta duración; nunca se reutilizará `event-media`. | ❌ No se crea |

**No se guardan binarios en PostgreSQL**: `event_media` solo guarda rutas, dimensiones, bytes y texto alternativo.

## 2. `event-media`

| Propiedad | Valor | Motivo |
|---|---|---|
| Público | Sí | Las imágenes se muestran en la invitación pública; firmar URLs en cada vista costaría solicitudes y rompería la caché de CDN |
| `file_size_limit` | **2 MB** (`2097152`) | Una variante de 1600 px optimizada pesa ~150–600 KB; el límite es la barrera final |
| `allowed_mime_types` | `image/webp`, `image/jpeg` | WebP preferido; JPEG solo como respaldo cuando el navegador no codifica WebP (Safari/iOS, ADR-030). PNG, SVG, GIF y otros: rechazados |

Riesgo aceptado del bucket público: quien tenga la URL exacta puede ver la imagen, aunque el evento siga en borrador. Las rutas llevan dos UUID (organización/evento) y el UUID de la imagen: no son enumerables, y `anon` no puede listar. Por eso **solo se suben fotos destinadas a la invitación**.

### 2.1 Convención de rutas y nombres

```
event-media/
└── org/{organization_id}/event/{event_id}/{media_id}-1600.{webp|jpg}
                                          /{media_id}-800.{webp|jpg}
```

- Nombres **únicos**: `media_id` es un UUID v4 aleatorio generado en el navegador; coincide con `event_media.id`.
- Las dos variantes de una imagen comparten formato (trigger `enforce_media_limits`).
- Archivos **inmutables**: no hay política `UPDATE`, así que no se puede sobrescribir (ni con `upsert`). Cambiar una foto = subir otra y borrar la anterior. Esto permite caché de 1 año (`cacheControl: 31536000`).
- `src/lib/media/storage-paths.ts` (`mediaObjectPaths`) es la única fuente de las rutas en la app.

## 3. Políticas sobre `storage.objects`

Todas `TO authenticated` y limitadas a `bucket_id = 'event-media'`. Funciones auxiliares en `private` (`SECURITY DEFINER`, `search_path = ''`):

| Función | Comprueba |
|---|---|
| `is_event_media_filename(name)` | Ruta exacta `org/{uuid}/event/{uuid}/{uuid}-(1600\|800).(webp\|jpg)` (minúsculas, sin subcarpetas) |
| `can_write_event_media_path(name)` | El evento existe, pertenece a esa organización y el usuario puede editarlo (`can_edit_event`: owner/editor, no archivado, no eliminado) |
| `can_upload_event_media(name)` | Las dos anteriores **y** menos de 100 archivos en la carpeta del evento |
| `can_read_event_media_path(name)` | El usuario es miembro con lectura del evento |

| Operación | Política | Quién |
|---|---|---|
| **SELECT** (listar/descargar por API) | `can_read_event_media_path(name)` | Miembros del evento (la Server Action descarga para verificar). La vista pública usa la URL pública y no pasa por RLS |
| **INSERT** | `can_upload_event_media(name)` | owner/editor del evento |
| **UPDATE** | — | Nadie (inmutables) |
| **DELETE** | `can_write_event_media_path(name)` | owner/editor del evento |

`anon`: sin políticas → no lista ni sube ni borra. `service_role` (scripts de mantenimiento) omite RLS.

## 4. Flujo de subida y validaciones

| Paso | Dónde | Validación |
|---|---|---|
| 1. Selección | Navegador (`validateOriginalImage`) | Extensión (`.jpg/.jpeg/.png/.webp`), tipo declarado y **firma real** (magic bytes) deben coincidir; ≤ 20 MB; ≤ 40 MP si la cabecera trae dimensiones |
| 2. Decodificación | Navegador (`createImageBitmap`) | Si no decodifica → "No pudimos leer la foto". Respeta la orientación EXIF; el resultado no conserva metadatos EXIF (ni GPS) |
| 3. Optimización | Navegador (`optimizeImage`) | Variantes 1600 px y 800 px (lado mayor). WebP o, si el navegador no lo codifica, JPEG (fondo blanco). Calidad 0.82 → 0.72 → 0.62 → 0.5 hasta caber en 2 MB |
| 4. Subida directa | Storage (JWT del usuario) | Políticas de §3 + `file_size_limit` + `allowed_mime_types`. Si falla una variante se borra la otra |
| 5. `registerMedia` | Server Action | Rutas calculadas en servidor; descarga ambas variantes y verifica con los bytes: formato esperado (`RIFF…WEBP` íntegro o JPEG con SOF), ≤ 2 MB, lado mayor ≤ 1600/800, misma proporción. No confía en nombre, extensión ni tipo declarado |
| 6. Registro | Base de datos | `event_media` + trigger `enforce_media_limits`: rutas exactas del propio evento, ≤ 60 MB por evento, ≤ 20 en galería |
| 7. Fallo en 5 o 6 | Server Action | Borra los objetos subidos y devuelve un error tipado (`VALIDATION`, `CONFLICT` por cuota) |

Estados en la interfaz (cola por archivo con vista previa local): *Optimizando… → Subiendo… → Verificando… → Lista* o error con mensaje y botón para descartar. Se procesan en serie para no agotar la memoria del teléfono.

## 5. Eliminación y limpieza

| Caso | Tratamiento |
|---|---|
| Eliminar foto (owner/editor) | `deleteMedia`: borra la fila (`cover_media_id` → `SET NULL`, RN-31). Si el evento **nunca se publicó**, borra los archivos al momento. Si se publicó, los conserva: la versión publicada (instantánea, ADR-029) puede seguir usándolos |
| Huérfanos | RPC `list_orphan_media(min_age)` (solo `service_role`): archivos con antigüedad ≥ 24 h que no están en `event_media` ni aparecen en la instantánea publicada de su evento; incluye archivos de eventos que ya no existen. Los de eventos con eliminación lógica se conservan. Se borran con `npm run storage:orphans -- --apply` (ver `docs/deployment/storage-maintenance.md`) |
| Purga de eventos eliminados (S-09, 30 días) | `npm run events:purge` (`scripts/lib/purge-events.mjs`): borra el prefijo del evento con la **API de Storage** y después la fila; si fallan las fotos, conserva la fila para reintentar. Nunca `delete from storage.objects` (no borra el archivo físico) |

### 5.1 Fotos por sección (0021, ADR-035)

Las fotos de sección son filas normales de `event_media`: mismas rutas, variantes y cuota de 60 MB por evento. `event_section_media` solo las relaciona con una sección. Quitar una foto de la sección no la elimina; eliminarla del evento la quita de todas partes (cascada).

| Sección | Espacio | Romantic | Elegant | Celebration |
|---|---|---|---|---|
| Introducción | Fondo | 1 | 1 | 1 |
| Anfitriones | Fotos | 2 | 2 | 2 |
| Historia | Fotos | 4 | 2 | 6 |
| Vestimenta | Fotos | 2 | 2 | 2 |
| Cierre | Fotos | 1 | 1 | 1 |

## 6. Imágenes optimizadas en la invitación pública (evaluación)

| Opción | Plan Free | Decisión |
|---|---|---|
| Image Transformations de Supabase (`/render/image`) | ❌ No incluido | Descartada |
| `next/image` con el optimizador del servidor | Consume CPU/RAM del hosting gestionado (Hostinger) y cachea en disco local | Descartada (ADR-011) |
| **Variantes pregeneradas + `srcset`** | ✅ Sin costo adicional | **Elegida** |

Implementación en el renderizador:
- **Portada** (imagen LCP): `srcset` 800w/1600w, `sizes="100vw"` (o `320px` en el arco), `fetchpriority="high"`, sin carga diferida, `width`/`height` para evitar saltos de diseño.
- **Galería**: `srcset` 800w/1600w, `sizes` por columna, `loading="lazy"`, `decoding="async"`, `width`/`height`.
- Un teléfono descarga la variante de 800 px (~60–150 KB) en lugar de la de 1600 px.
- Caché de 1 año en CDN y navegador (archivos inmutables) → las visitas repetidas no consumen *egress* sin caché.

## 7. Límites del plan gratuito que afectan al MVP

Fuente: supabase.com/pricing, consultado el 2026-11-04.

| Límite (Free) | Valor | Impacto en el MVP | Mitigación |
|---|---|---|---|
| Almacenamiento de archivos | **1 GB** total | ~3 MB por evento típico (portada + 8 fotos) → ~300 eventos; en el peor caso (cuota de 60 MB llena) ~16 eventos | Cuota por evento (60 MB), tope de 100 archivos por evento, limpieza de huérfanos, monitoreo |
| *Egress* sin caché | **5 GB/mes** | Es el límite **más probable**: ~1 MB por primera visita de una invitación con portada + galería en móvil → ~5 000 visitas/mes sin caché | Variantes de 800 px en móvil, `loading="lazy"` en galería, caché de 1 año |
| *Egress* con caché (CDN) | **5 GB/mes** | Visitas repetidas y compartidas | Caché inmutable |
| Tamaño máximo por archivo (plataforma) | 50 MB | Sin impacto (el bucket limita a 2 MB) | — |
| Image Transformations | No incluido | No se pueden generar tamaños al vuelo | Variantes en el navegador |
| Pausa por inactividad | Tras 1 semana sin actividad | Las URLs públicas dejan de responder mientras el proyecto está pausado | Producción con tráfico regular; el proyecto de desarrollo puede pausarse sin impacto |
| Proyectos activos | 2 | Desarrollo + producción (AP-04) | — |

Al pasar a Pro: 100 GB de almacenamiento y 250 GB de *egress* incluidos. **Señales para migrar:** almacenamiento > 70 % o *egress* > 3.5 GB en un mes (revisar *Usage* en el panel de Supabase).
