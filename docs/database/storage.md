# Supabase Storage

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Implementa D-05, RN-28 a RN-31 y ADR-011. El bucket y sus políticas se crearán por migración tras la aprobación.

## 1. Bucket

| Propiedad | Valor | Motivo |
|---|---|---|
| Nombre | `event-media` | Único bucket del MVP |
| Público | **Sí** (lectura por URL pública/CDN) | Las imágenes se muestran en invitaciones públicas; evita firmar URLs en cada carga y consumir funciones de pago |
| `file_size_limit` | `5242880` (5 MB) | RN-28; segunda barrera tras el redimensionado en el navegador |
| `allowed_mime_types` | `image/webp`, `image/jpeg`, `image/png` | RN-28. En el MVP la app solo sube WebP; JPEG/PNG se permiten para no romper un posible respaldo sin conversión |

Riesgo aceptado del bucket público: quien conozca la URL exacta puede ver la imagen, incluso de eventos en borrador. Las rutas contienen UUID aleatorios (no enumerables) y las imágenes son, por naturaleza, contenido para mostrar en la invitación. **No se suben documentos privados a este bucket.**

## 2. Convención de rutas

```
event-media/
└── org/{organization_id}/event/{event_id}/{media_id}-1600.webp
                                         /{media_id}-800.webp
```

- `media_id` = `event_media.id` (UUID generado por la app antes de subir).
- La ruta codifica organización y evento para que las políticas de Storage verifiquen permisos con `storage.foldername(name)` sin consultar `event_media`.
- Archivos **inmutables**: editar una imagen = subir una nueva y borrar la anterior (no hay `update`/`upsert`), lo que además evita problemas de caché de CDN.

## 3. Políticas sobre `storage.objects`

Todas `TO authenticated`, limitadas a `bucket_id = 'event-media'`. Se usa una función auxiliar que valida la ruta completa:

```sql
-- true si la ruta es org/{org}/event/{event}/{archivo} y el evento pertenece a esa organización
-- y el usuario puede editarlo (owner/editor, no archivado, no eliminado)
create function private.can_write_event_media_path(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = 'org'
     and (storage.foldername(p_name))[3] = 'event'
     and exists (
       select 1 from public.events e
       where e.id::text = (storage.foldername(p_name))[4]
         and e.organization_id::text = (storage.foldername(p_name))[2]
         and private.can_edit_event(e.id));
$$;
```

| Operación | Política |
|---|---|
| **SELECT** (listar/descargar vía API) | `bucket_id = 'event-media' AND private.can_read_event(((storage.foldername(name))[4])::uuid)` — necesaria para que `registerImage` verifique el objeto con la sesión del usuario. La visualización pública no requiere política (bucket público). |
| **INSERT** | `bucket_id = 'event-media' AND private.can_write_event_media_path(name)` |
| **UPDATE** | — (sin política: archivos inmutables) |
| **DELETE** | `bucket_id = 'event-media' AND private.can_write_event_media_path(name)` |

`anon`: sin políticas (solo lectura pública por URL, que no pasa por RLS).

## 4. Flujo y validaciones

| Paso | Dónde | Validación |
|---|---|---|
| 1. Selección | Navegador | Tipo declarado y tamaño original (UX) |
| 2. Conversión | Navegador | WebP 1600 px y 800 px (lado mayor), calidad ≈ 0.82 |
| 3. Subida directa | Storage (JWT del usuario) | Política INSERT + `file_size_limit` + `allowed_mime_types` |
| 4. `registerImage` | Server Action | Ambos objetos existen; tamaño real; **magic bytes** (`RIFF....WEBP`, `FF D8 FF`, `89 50 4E 47`); dimensiones razonables |
| 5. Registro | Base de datos | `event_media` + trigger `enforce_media_limits` (≤ 60 MB por evento, ≤ 20 en galería) |
| 6. Fallo en 4 o 5 | Server Action | Borra los objetos subidos y devuelve error tipado (`QUOTA_EXCEEDED`, `INVALID_FILE`) |

## 5. Eliminación y limpieza

| Caso | Tratamiento |
|---|---|
| Eliminar imagen | Server Action: borra fila de `event_media` (FK `cover_media_id` → `SET NULL`, RN-31) y luego ambos objetos. Si falla el borrado del objeto, queda como huérfano y lo recoge la limpieza |
| Huérfanos (subidos sin registrar, o borrado fallido) | Script de mantenimiento (servidor, *secret key*) que lista `org/*/event/*` y elimina objetos sin fila en `event_media` con antigüedad > 24 h. Ejecución manual en el MVP |
| Purga de eventos eliminados (S-09, 30 días) | Script de mantenimiento: por cada evento con `deleted_at < now() - 30 días`, borra el prefijo `org/{org}/event/{event}/` vía **API de Storage** y después la fila del evento (cascada). No se borran filas de `storage.objects` con SQL (no elimina los archivos) |

Los scripts de mantenimiento se documentarán en `docs/deployment/` y solo se ejecutan con autorización.

## 6. Consumo estimado (Supabase Free: 1 GB)

| Concepto | Valor |
|---|---|
| Imagen típica | ~250 KB (1600 px) + ~80 KB (800 px) ≈ 330 KB |
| Evento con portada + 20 de galería | ≈ 7 MB (muy por debajo de la cuota de 60 MB) |
| Capacidad aproximada | ~140 eventos con galería completa típica; ~16 eventos en el peor caso (cuota llena) |

Se monitoreará el uso de Storage y *egress* desde el panel de Supabase.
