# Arquitectura de información

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Rutas alineadas con `docs/architecture/folder-structure.md`. Identificadores de pantalla (`P-xx` panel, `I-xx` invitación) usados en `screen-specifications.md`.

## 1. Dos experiencias

| | **A. Panel** | **B. Invitación pública** |
|---|---|---|
| Usuario | Organizador (owner / editor / viewer), operador | Invitado sin cuenta |
| Objetivo emocional | "Tengo todo bajo control y mi evento se ve precioso" | "Qué emoción, quiero ir" + "confirmar fue facilísimo" |
| Sistema visual | Sistema del panel (`design-system.md`) | Tema de la plantilla (`invitation-themes.md`) |
| Navegación | Jerárquica: organización → evento → área | Lineal: desplazamiento vertical + navegación flotante |
| Dispositivo principal | Celular y laptop | Celular (desde WhatsApp) |

## 2. Mapa del panel

```
getinvite
├── Acceso (sin sesión)
│   ├── P-01 Iniciar sesión ............................ /login
│   ├── P-02 Crear cuenta .............................. /signup
│   ├── P-03 Verifica tu correo ........................ /verify-email
│   ├── P-04 Recuperar contraseña ...................... /forgot-password
│   └── P-04b Nueva contraseña ......................... /reset-password
│
├── P-19 Aceptar invitación de miembro ................. /app/invitations/[token]
│
└── Organización activa ................................ /app/[orgId]
    ├── P-05 Mis eventos (inicio de la organización) ... /app/[orgId]
    ├── P-06 Crear evento (asistente 3 pasos) .......... /app/[orgId]/events/new
    ├── P-17 Organización
    │   ├── Datos de la organización ................... /app/[orgId]/settings
    │   └── Miembros e invitaciones (owner) ............ /app/[orgId]/members
    ├── P-18 Mi perfil ................................. (diálogo/hoja desde el menú de cuenta)
    │
    └── Evento ......................................... /app/[orgId]/events/[eventId]
        ├── P-08 Resumen (dashboard del evento) ........ /…/[eventId]
        ├── Invitación
        │   ├── P-09 Editor (diseño y secciones) ....... /…/[eventId]/editor
        │   ├── P-07 Plantillas ........................ /…/[eventId]/template
        │   ├── P-10 Fotografías ....................... /…/[eventId]/media
        │   └── P-21 Vista previa ...................... /…/[eventId]/preview
        ├── Invitados
        │   ├── P-11 Lista de grupos ................... /…/[eventId]/guests
        │   ├── P-12 Detalle de grupo .................. /…/[eventId]/guests/[groupId]  (hoja lateral en escritorio)
        │   └── P-13 Importar CSV ...................... /…/[eventId]/guests/import
        ├── Confirmaciones
        ├── Mensajes (Invitación · Recordatorio · Aviso de cambio; owner y editor)
        ├── Entrada (registro de llegada con QR o por nombre; owner y editor, pantalla completa)
        │   ├── P-14 Respuestas (actividad) ............ /…/[eventId]/responses
        │   └── P-14b Por revisar (confirmación abierta)  /…/[eventId]/responses?tab=review
        └── Ajustes
            └── P-15 Administrar el evento ............. /…/[eventId]/settings
                 (General · Confirmaciones · WhatsApp · Publicación · Zona de riesgo)

Panel interno
└── P-20 Operador: habilitación de eventos ............. /operator
```

> **Nota de rutas (UX-06, aprobada):** la arquitectura definía `/…/[eventId]/open-rsvp` solo para "por revisar". Como la pestaña "Confirmaciones" reúne dos vistas (Respuestas y Por revisar), se sustituye esa ruta por `/…/[eventId]/responses` con `?tab=review`. Es un cambio de nombre de ruta, sin impacto en datos.

## 3. Modelo de navegación del panel

### 3.1 Niveles
1. **Organización** (`OrgSwitcher` en la barra lateral/menú de cuenta). La mayoría de usuarios tiene una sola: el selector solo aparece si hay ≥ 2.
2. **Evento** (`EventCover` + `EventNav`): cinco áreas fijas.
3. **Área** (contenido de la pestaña).

### 3.2 `EventNav` — las cinco áreas
| Pestaña | Icono | Contiene | Visible para |
|---|---|---|---|
| **Resumen** | sparkles | Dashboard del evento | todos |
| **Invitación** | palette | Editor, plantillas, fotos, vista previa | todos (viewer: solo vista previa) |
| **Invitados** | users | Grupos, enlaces, WhatsApp, QR, importación | todos (viewer: solo lectura) |
| **Confirmaciones** | heart | Actividad de respuestas, mensajes, por revisar | todos (viewer: solo lectura) |
| **Administrar** | settings | Archivar y eliminar; lo demás está en el editor | owner |

### 3.3 Visibilidad de acciones por rol
| Acción | owner | editor | viewer |
|---|---|---|---|
| Crear evento | ✅ | ✅ | oculto |
| Editar invitación / invitados | ✅ | ✅ | controles ocultos; aviso "Tienes acceso de solo lectura" en la primera visita |
| Publicar / pausar | ✅ | ✅ | oculto |
| Archivar / eliminar evento | ✅ | oculto | oculto |
| Miembros | ✅ | oculto (menú) | oculto |

### 3.4 Puntos de entrada
| Situación | Destino |
|---|---|
| Inicio de sesión | Última organización usada → P-05 (o directamente P-08 si la organización tiene un solo evento activo) |
| Usuario nuevo verificado | P-05 en estado vacío con "Crea tu primer evento" |
| Enlace de invitación de miembro | P-19 → tras aceptar, P-05 de esa organización |

## 4. Mapa de la invitación pública

```
I-01 Invitación personalizada ......... /i/[token]
I-02 Invitación general ............... /e/[slug]
   ├── Portada
   ├── (I-01) Saludo personalizado
   ├── Secciones visibles en el orden configurado
   ├── Confirmación (estados I-05 enviado / I-06 cerrado)
   └── Cierre
I-03 Enlace no válido ................. /i/[token] (token inexistente o revocado; evento no disponible)
I-04 Invitación no disponible ......... /e/[slug] (evento pausado)
404 genérico .......................... /e/[slug] inexistente, borrador o archivado
```

Navegación: desplazamiento vertical continuo; navegación flotante con accesos a Programa, Ubicación y Confirmar; anclas con `scroll-margin-top`.

## 5. Glosario de etiquetas de interfaz

Términos únicos en toda la UI (evitar sinónimos):

| Concepto | Etiqueta UI | Evitar |
|---|---|---|
| Grupo familiar / invitación individual | **Grupo** ("Familia Pérez", "Andrea Ruiz") | Familia, invitación, mesa |
| Lugares asignados | **Pases** | Lugares, boletos, cupos |
| Invitado con nombre | **Invitado** | Nominal (término interno) |
| Acompañante en pase libre | **Acompañante** | +1 |
| RSVP | **Confirmación** / "Confirmar asistencia" | RSVP (solo en textos técnicos internos) |
| Estados | **Confirmado · No asiste · Pendiente · Parcial · Por revisar** | Aceptado, rechazado |
| Enlace personalizado | **Enlace personal** | Token, link |
| Enlace genérico | **Enlace general** | Público |
| Publicar / Pausar | **Publicar · Pausar · Reanudar · Archivar** | Activar, desactivar |
| Fecha límite | **Fecha límite para confirmar** | Deadline |
| RSVP abierto | **Confirmación abierta** ("Permitir confirmar desde el enlace general") | |
| Organización | **Organización** (en la UI de un usuario con una sola organización se muestra poco) | Cuenta, empresa |

## 6. Jerarquía de contenido por área (resumen)

| Pantalla | 1.º (lo que se ve primero) | 2.º | 3.º |
|---|---|---|---|
| P-05 Mis eventos | Tarjetas de eventos con foto y progreso | Crear evento | Eventos archivados (colapsado) |
| P-08 Resumen | Portada del evento + cuenta regresiva + anillo de confirmaciones | Próximos pasos / compartir | Actividad reciente, desglose |
| P-09 Editor | Vista previa viva | Lista de secciones | Tema (paleta, tipografía) |
| P-11 Invitados | Buscador + filtros + lista | Totales de pases | Importar, exportar |
| P-14 Confirmaciones | Actividad de respuestas con mensajes | Por revisar | Exportar |
| I-01 Invitación | Portada emocional | Saludo personal + fecha | Programa, ubicación, confirmar |
