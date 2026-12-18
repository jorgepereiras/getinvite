# Módulo de eventos

> Estado: **Borrador v0.1 — pendiente de aprobación**
> Funcionalidad F-04 (y la parte de F-05 de elegir diseño, sin editor de invitaciones).

## 1. Alcance

| Incluido | Fuera de esta iteración |
|---|---|
| Listar eventos (activos y archivados) | Editor de invitación (F-06/F-07): secciones, tema, fotos |
| Crear evento con asistente guiado de 3 pasos (tipo → datos → diseño) | Panel del operador para habilitar eventos (F-03) |
| Editar: nombre, descripción interna, fecha, hora, zona horaria, enlace (solo en borrador) | Invitación pública (`/e/{slug}`), invitados, RSVP |
| Ubicaciones (alta, edición y baja; máximo 5) | Eliminación lógica desde la interfaz (agregada en C-6: `deleteEvent` → RPC `soft_delete_event`) |
| Fecha límite de confirmación | |
| Estados: publicar, pausar, reanudar, archivar (owner) | |
| Vista general con lista de verificación para publicar | |

**Decisión registrada (2026-11-04):** la "descripción" es una **nota interna privada** (`events.description`, ≤ 500 caracteres), visible solo para el equipo y nunca publicada.

## 2. Rutas

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/app/{orgId}` | Mis eventos: tarjetas, estado vacío, "Archivados (n)" | Miembro |
| `/app/{orgId}/events/new` | Asistente (pasos 1 y 2) | Owner/editor (viewer → 404) |
| `/app/{orgId}/events/{eventId}` | Resumen: detalles, ubicaciones, próximos pasos, publicación | Miembro (viewer sin acciones) |
| `/app/{orgId}/events/{eventId}/template` | Diseño (paso 3 con `?onboarding=1`) | Owner/editor |
| `/app/{orgId}/events/{eventId}/settings` | Ajustes: General, Diseño, Ubicaciones, Confirmaciones, Publicación, Zona de riesgo (owner) | Owner/editor |

## 3. Flujo de creación guiada

```
Mis eventos ─▶ "Crear mi primer evento" / "Nuevo evento"
  Paso 1 · ¿Qué vamos a celebrar?  [Boda] [XV años]                    (Continuar se activa al elegir)
  Paso 2 · Datos esenciales
      Nombre (interno) → el enlace se propone automáticamente (slugify)
      Fecha · Hora · Zona horaria (México primero; todas las IANA después)
      Enlace: comprobación de disponibilidad en vivo (debounce 400 ms) + sugerencias si está ocupado
      Descripción interna (opcional)
      [Crear evento] → INSERT (borrador) → trigger crea 11 secciones + habilitación
  Paso 3 · Diseño: solo los compatibles con el tipo (Boda: Romantic, Elegant · XV: Elegant, Celebration)
      [Usar este diseño] → Resumen con "Próximos pasos"
```

Próximos pasos (lista de verificación, mismas reglas que el trigger de publicación, RN-11):
1. Elegir el diseño · 2. Agregar al menos una ubicación · 3. Fecha límite (si la confirmación está visible) · 4. Activación por el equipo (D-01). Cada pendiente enlaza a donde se completa.

## 4. Reglas de negocio aplicadas

| Regla | App (validación y mensajes) | Base (garantía) |
|---|---|---|
| El evento pertenece siempre a una organización | `organization_id` sale de la membresía verificada | `NOT NULL` + FK `RESTRICT` |
| No se puede cambiar la organización propietaria | El formulario no tiene ese campo; la acción no lo lee | Sin privilegio `UPDATE (organization_id)` + trigger `IMMUTABLE_FIELD` |
| Tipo inmutable (RN-09) | No editable en ajustes | Trigger `IMMUTABLE_FIELD` |
| Fecha futura al crear | zod en la zona del evento | — (al editar se permite pasada: corrección de errores) |
| Zona horaria válida | `Intl.supportedValuesOf` | Trigger contra `pg_timezone_names` |
| `starts_at` = hora de pared + zona | — | Trigger (`AT TIME ZONE`) |
| Fecha límite < inicio (RN-55) | zod (fecha y hora juntas) | `CHECK events_rsvp_deadline_before_start` |
| Slug único global, formato (RN-12) | zod + `is_slug_available` + sugerencias | `UNIQUE` + `CHECK` |
| Slug inmutable tras publicar | Campo bloqueado en ajustes | Trigger `SLUG_LOCKED` |
| Transiciones de estado (RN-13) | Solo se muestran acciones válidas | Trigger `INVALID_STATUS_TRANSITION` |
| Publicar exige requisitos (RN-11) | Lista de verificación + mensaje con lo que falta | Trigger `PUBLISH_REQUIREMENTS` (detalle: `template,location,rsvp_deadline,enablement`) |
| Archivar solo owner, archivado de solo lectura | Zona de riesgo solo para owner + confirmación | Trigger `OWNER_REQUIRED`; políticas `status <> 'archived'` |
| Plantilla compatible con el tipo | Solo se listan compatibles | Trigger `TEMPLATE_NOT_COMPATIBLE` |
| Ubicaciones: máx. 5, enlaces de Google Maps/Waze (S-11) | zod | Trigger `MAX_ROWS_EXCEEDED` + `CHECK` de URL |
| Evento publicado conserva ≥ 1 ubicación | Acción `deleteLocation` lo impide | (trigger de publicación al republicar) |
| Ediciones simultáneas (S-08) | `version` en formularios: si cambió, "Alguien más actualizó…" | Trigger incrementa `version` |

## 5. Migraciones de esta iteración

| Archivo | Contenido |
|---|---|
| `20261104090001_events_module.sql` | `events.description` (privada, ≤ 500) con privilegios de columna; RPC `is_slug_available(slug)` (solo responde sí/no) |
| `20261104090002_events_starts_at_default.sql` | `DEFAULT now()` en `events.starts_at` (el trigger siempre lo recalcula; evita que figure como obligatorio en los tipos generados) |

Ambas validadas en local (PGlite, 61 comprobaciones), con *dry-run* y aplicadas al proyecto `dev` con autorización.

## 6. Implementación

| Capa | Archivos |
|---|---|
| Dominio (puro) | `src/features/events/domain/{slug,datetime,status}.ts` |
| Validación | `src/features/events/schemas.ts` |
| Datos (DAL) | `src/features/events/data/queries.ts` (`getEventAccess`, `requireEventAccess`, `listOrganizationEvents`, `getEventDetail`) |
| Acciones | `src/features/events/actions.ts` (crear, slug, editar, fecha límite, estado, diseño, ubicaciones) |
| UI | `src/features/events/components/*`, `src/components/ui/{radio-card,confirm-dialog}.tsx` |
| Catálogo de diseños | `src/templates/registry.ts` (verificado contra la tabla `templates`) |

## 7. Pruebas

| Tipo | Resultado | Cobertura |
|---|---|---|
| Unitarias | 80 (31 nuevas) | slugify y sugerencias, fechas de pared y zonas, formato, transiciones, checklist, esquemas (fecha futura, fecha límite, URLs de mapas, no acepta `organizationId`) |
| Integración (Supabase dev) | 47 (23 nuevas) | Catálogo de plantillas = código; crear (editor), 11 secciones, `starts_at` en UTC; slug único entre organizaciones; `is_slug_available`; viewer y otra organización no crean; aislamiento de lectura (incluida la descripción privada); editar y recálculo por zona; **no se puede cambiar `organization_id` ni el tipo**; fecha límite; plantilla compatible; viewer/B no editan; versión obsoleta; ubicaciones (alta, dominio inválido, aislamiento); publicar sin habilitación; publicar/pausar/reanudar; slug bloqueado; archivar solo owner; archivado en solo lectura |
| E2E (escritorio + móvil) | 33 (16 nuevas) | Asistente completo, validación del asistente, ajustes (datos, ubicación con URL inválida y válida, fecha límite inválida y válida), checklist 3/4 y publicación que exige activación, archivar con diálogo (cancelar y confirmar), listado de archivados, evento ajeno → 404 |

Las pruebas reutilizan una sesión por usuario (límite de inicios de sesión de Supabase Auth) y eliminan todos sus datos al terminar (verificado: 0 usuarios, organizaciones y eventos residuales).
