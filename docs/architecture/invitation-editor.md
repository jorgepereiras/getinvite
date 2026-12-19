# Editor de invitaciones (F-06)

Editor estructurado que escribe con los mismos esquemas del motor (ver `invitation-engine.md`). **No es un editor libre**: solo permite textos, imágenes, paletas y tipografías del catálogo de la plantilla, mostrar/ocultar y reordenar secciones predefinidas. Decisiones: ADR-029 (borrador y publicación) y ADR-036 (pantalla completa y guardado automático).

## Ruta y acceso

| Ruta | Quién | Notas |
|---|---|---|
| `/app/[orgId]/events/[eventId]/editor` | owner / editor | `viewer` o evento ajeno → 404 (`requireEventAccess`). Evento archivado → vuelve al resumen. Sin plantilla → "Elegir diseño". `?parte=`, `?ajuste=` o `?vista=` abren una parte concreta. |
| `/preview/[orgId]/[eventId]?embed=1` | miembros | Vista previa embebida en el editor (iframe del mismo origen). Encabezados: `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`. |

## Estructura

```
src/features/invitation-editor/
  domain/clabe.ts          dígito verificador de CLABE
  domain/draft.ts          huella del borrador, partes incompletas, orden
  domain/section-guide.ts  ayudas, ideas de texto y resumen de cada parte
  domain/view.ts           vista abierta ↔ parámetros de la URL
  schemas.ts               saveDraftSchema, validateSectionOrder, medios, programa, regalos, cuentas
  data.ts                  getEditorData (acceso + secciones + medios + listas + estado de publicación)
  actions.ts               Server Actions (todas reciben organizationId enlazado en el servidor)
  components/
    invitation-editor.tsx  barra superior, Contenido/Diseño/Ajustes, vista previa
    use-draft.ts           guardado automático, deshacer y conflictos
    content-panel.tsx      partes de la invitación, orden y partes por agregar
    settings-panel.tsx     fecha, confirmaciones, enlace y WhatsApp, visibilidad
    publish-button.tsx     confirmación de publicar y lo que falta
    section-inspector.tsx  formulario por tipo de sección (campos de los esquemas zod)
    design-panel.tsx       estilo, paleta, color de acento validado (contraste WCAG) y tipografías permitidas
    media-panel.tsx        portada y galería (subida optimizada, texto alternativo)
    list-editors.tsx       ubicaciones, programa, mesas de regalos, cuentas bancarias
    fields.tsx             campos reutilizables con contador y errores
    preview-frame.tsx      iframe móvil (390×844) o escritorio (1280×800) escalado
    live-preview.tsx       receptor de postMessage dentro del iframe
    use-unsaved-guard.ts   guarda al salir; confirma si hay un formulario a medias
```

## Flujo de edición

1. `getEditorData` carga el borrador (`get_invitation_preview`), las filas de secciones, medios, listas y `get_publication_state`.
2. El estado del borrador vive en el cliente. Cada cambio se valida por sección con `parseSectionConfig` (los errores se marcan en la lista: "Falta completar un dato") y se envía al iframe por `postMessage` (mismo origen, tipo `PREVIEW_MESSAGE`); el iframe renderiza con el **mismo** `InvitationRenderer`. Al tocar una parte, el iframe avisa al editor (`SELECT_MESSAGE`) para que abra sus campos.
3. Guardado automático (`use-draft.ts`) → `setInvitationTemplate` si cambió el estilo, y `saveInvitationDraft`:
   - zod (`saveDraftSchema`): tipos conocidos, tema solo con ids del catálogo y colores hex, orden válido (portada primera y cierre último, ambos visibles; sin posiciones repetidas).
   - Revalida cada configuración contra el tipo **real** de la fila en la base (no el que envía el cliente).
   - RPC `save_invitation_draft` (SECURITY INVOKER, RLS aplica): bloquea el evento, compara `version` (`VERSION_CONFLICT`), exige todas las secciones del evento y actualiza tema + secciones en una transacción.
4. Indicador: "Guardando…" / "Borrador guardado" / "Guardado. Falta publicar" / "Publicada y al día". **Deshacer** revierte textos, orden y diseño. Al salir se guarda lo pendiente; solo se pregunta si falló el guardado o hay un formulario a medias.
5. Las listas (ubicaciones, programa, regalos, cuentas) y las imágenes se guardan al momento con sus propias acciones; no forman parte del borrador en memoria.

## Borrador y publicación

| | Borrador | Versión publicada |
|---|---|---|
| Dónde | `events.theme`, `event_sections`, tablas de listas | `event_publications.payload` (instantánea JSON) |
| Quién la lee | editor y vista previa (miembros) | `/e/[slug]` vía `get_public_invitation` (solo `service_role`) |
| Cuándo cambia | sola, al editar | al pulsar **Publicar** / **Publicar cambios** |

- `publish_invitation(event_id)`: verifica `can_edit_event`; si el evento está en borrador lo publica (las reglas de publicación del trigger siguen aplicando) y toma la instantánea con `private.snapshot_invitation` (misma lista blanca de `invitation_payload`).
- `get_publication_state(event_id)` → `{ publishedAt, hasUnpublishedChanges }` comparando la instantánea con el borrador actual. El editor muestra "Guardado. Falta publicar".
- Un evento **no publicado no es público** (la RPC pública devuelve `null` sin instantánea, aunque esté habilitado).
- El `payload` no tiene `GRANT` de columna para `authenticated`: los miembros solo ven fecha y autor de la publicación.

## Imágenes

- El navegador valida el original (extensión + tipo + firma real), lo redimensiona a 1600 px y 800 px (WebP, o JPEG en Safari/iOS) y sube directo a Storage (`org/{org}/event/{event}/{media}-{1600|800}.{webp|jpg}`); las políticas de Storage limitan nombre y ruta al evento propio. Cola con vista previa y estado por archivo (`use-media-uploads.ts`).
- `registerMedia` verifica en el servidor, con los bytes, formato, tamaño (≤ 2 MB), dimensiones y proporción de ambas variantes, y la cuota (`enforce_media_limits`); si algo falla elimina los archivos subidos. Detalle: `docs/database/storage.md`.
- `deleteMedia` conserva los archivos si el evento se publicó alguna vez (la instantánea puede referenciarlos).

## Pruebas

- Unitarias: `src/features/invitation-editor/editor.test.ts` (orden de secciones, tema, listas, CLABE), `domain/draft.test.ts` y `domain/view.test.ts`.
- Integración (Supabase real): `src/test/editor.integration.test.ts` — guardado atómico, renderizado después de guardar, orden/visibilidad, `VERSION_CONFLICT`, viewer y ajeno sin permiso, no publicado = no público, separación borrador/publicación, rutas de Storage.
- E2E: `e2e/editor.spec.ts` — guardado automático, deshacer, partes incompletas, orden, agregar/quitar, tocar la vista previa, estilo, portada, salida, dos personas a la vez, ajustes, publicación, 404 de evento ajeno y móvil.

## Pendiente

- Edición simultánea: hoy gana el primero; el segundo recibe "Alguien más cambió esta invitación" y debe cargar la última versión (sin fusión).
- Recorte de imágenes y orden de galería por arrastre: fuera del MVP.
