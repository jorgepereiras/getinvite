# Especificación de pantallas

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Wireframes textuales: **M** = móvil (390 px), **D** = escritorio (≥ 1024 px). Componentes de `design-system.md` §8. Estados estándar de §9 salvo que se indique otra cosa. Textos entre comillas son el copy definitivo propuesto.

---

## Panel

### P-01 Iniciar sesión · P-02 Crear cuenta · P-03 Verifica tu correo · P-04 Recuperar contraseña

**Composición (D):** pantalla dividida. Izquierda 55 %: fotografía editorial de ambiente (mesa de boda, flores) con cita en Fraunces itálica ("Cada detalle de tu celebración, en un solo lugar"). Derecha 45 %: formulario centrado de 400 px sobre `paper`.
**(M):** la fotografía se convierte en una franja superior de 160 px con el logotipo; el formulario ocupa el resto.

```
D ┌───────────────────────────┬────────────────────────┐
  │                           │  getinvite (logotipo)  │
  │   (foto editorial)        │  Bienvenida de nuevo   │ display-lg
  │                           │  Correo  [__________]  │
  │  "Cada detalle de tu      │  Contraseña [_______]👁 │
  │   celebración…"           │  ¿Olvidaste tu contraseña?
  │                           │  [  Iniciar sesión   ] │ primary
  │                           │  ¿No tienes cuenta? Crear cuenta
  └───────────────────────────┴────────────────────────┘
```
- P-02: Nombre · Correo · Contraseña (con requisitos visibles en vivo) · Casilla "Acepto los términos y el aviso de privacidad" · "Crear cuenta".
- P-03: ilustración de sobre, "Revisa tu correo", texto con el correo enmascarado (`ma•••@gmail.com`), botón "Reenviar correo" (cuenta atrás 60 s), enlace "Usar otro correo".
- P-04: correo → "Te enviamos un enlace si el correo está registrado" (mensaje idéntico siempre). P-04b: nueva contraseña + confirmar.
- **Estados:** envío (`loading` en botón); error de credenciales "Correo o contraseña incorrectos" (`InlineAlert` sobre el formulario); demasiados intentos "Por seguridad, espera unos minutos"; sesión expirada (llega con `?expired=1`) "Tu sesión expiró, vuelve a iniciar sesión".

### P-05 Mis eventos

**Propósito:** inicio de la organización; elegir o crear un evento.

```
M ┌──────────────────────────────┐      D ┌────────┬──────────────────────────────────────────┐
  │ getinvite            (avatar)│        │Sidebar │ Mis eventos              [+ Nuevo evento]│
  │ Hola, Mariana                │        │        │                                          │
  │ Tus celebraciones            │        │        │ ┌──────────────┐ ┌──────────────┐ ┌────┐ │
  │ ┌──────────────────────────┐ │        │        │ │ (foto 4:3)   │ │ (foto 4:3)   │ │ +  │ │
  │ │ (foto portada 4:3)       │ │        │        │ │ Boda Mariana │ │ XV Sofía     │ │Nuevo│ │
  │ │ ● Publicado              │ │        │        │ │ & Luis       │ │ ○ Borrador   │ │evento│
  │ │ Boda Mariana y Luis      │ │        │        │ │ 14 jun 2027  │ │ 20 sep 2027  │ └────┘ │
  │ │ 14 jun 2027 · faltan 223d│ │        │        │ │ ███████░ 140/250│ Sin invitados│        │
  │ │ ███████░░ 140 de 250     │ │        │        │ └──────────────┘ └──────────────┘        │
  │ └──────────────────────────┘ │        │        │ ▸ Archivados (2)                          │
  │ [ + Crear evento ]           │        └────────┴──────────────────────────────────────────┘
  └──────────────────────────────┘
```
- `EventCard`: foto de portada (o patrón del tema), `StatusBadge`, nombre interno (Fraunces 22 px), fecha y "faltan N días"/"Realizado", barra de confirmaciones (personas confirmadas / pases).
- Orden: próximos por fecha ascendente; realizados después; archivados en sección colapsada.
- **Vacío:** ilustración de sobre con anillos, "Tu primera celebración empieza aquí", texto "Crea tu evento, elige un diseño y compártelo en minutos", botón "Crear mi primer evento".
- **Carga:** 3 tarjetas `Skeleton`. **Viewer:** sin botón crear.

### P-06 Crear evento (asistente)

Pantalla completa sin barra lateral, con indicador "Paso 1 de 3" y botón cerrar (vuelve a P-05; si ya se creó el evento, queda en borrador).

```
Paso 1 · ¿Qué vamos a celebrar?
┌──────────────────────┐ ┌──────────────────────┐
│  (ilustración anillos)│ │ (ilustración tiara)  │   RadioCard grandes con foto/ilustración
│  Boda                 │ │ XV años              │
└──────────────────────┘ └──────────────────────┘
                                   [Continuar]

Paso 2 · Los datos esenciales
Nombre del evento (solo lo ves tú)  [Boda Mariana y Luis      ]
Fecha                               [14/06/2027] Hora [18:00]
Zona horaria                        [Ciudad de México (GMT-6) ▾]
Enlace de tu invitación             tudominio.com/e/[mariana-y-luis] ✓ Disponible
                                   [Atrás] [Crear evento]

Paso 3 · Elige el estilo de tu invitación   → P-07 en modo asistente
                                   [Omitir por ahora] [Usar este diseño]
```
- El slug se propone desde el nombre y se valida al escribir (debounce 400 ms).
- Al pulsar "Crear evento" se crea en borrador (estado `loading`); errores de servidor en `InlineAlert`.
- Texto de ayuda bajo Fecha: "Podrás cambiarla después".

### P-07 Selector de plantillas

```
M  Elige el estilo de tu invitación
   [Todas] [Romántico] [Elegante]               ← chips (según tipo de evento)
   ┌────────────────────────────┐
   │  (vista de teléfono con    │   Tarjeta alta: captura viva de la plantilla
   │   portada de ejemplo)      │   con datos de ejemplo o los del evento
   │  Romantic                  │
   │  Delicada y luminosa…      │
   │  ● ● ● ●  paletas          │
   │  [Vista previa] [Elegir]   │
   └────────────────────────────┘
D  Rejilla de 2–3 tarjetas grandes; "Vista previa" abre un diálogo amplio con PhoneFrame
   desplazable y selector de paleta para probar.
```
- Plantilla actual marcada "En uso". Cambiar en evento publicado → `ConfirmDialog` "Tus invitados verán el nuevo diseño de inmediato".
- Datos de ejemplo: nombres "Ana & Diego" / "Valentina" si el evento no tiene contenido.

### P-08 Resumen del evento (dashboard)

**No es una rejilla de KPI.** Es la "portada" del evento con el progreso como protagonista.

```
D ┌───────────────────────────────────────────────────────────────────────────┐
  │ EventCover (foto a sangre, degradado)                                     │
  │   ● PUBLICADO                                                             │
  │   Mariana & Luis                    (display-xl blanco)                   │
  │   Sábado 14 de junio de 2027 · 18:00     Faltan 223 días                  │
  │   [Compartir ▾]  [Ver invitación ↗]                                        │
  ├───────────────────────────────────────────────────────────────────────────┤
  │ Resumen · Invitación · Invitados · Confirmaciones · Ajustes   (EventNav)  │
  ├──────────────────────────────────────────────┬────────────────────────────┤
  │  ( ProgressRing )   140                       │ Próximos pasos  ▓▓▓▓░ 4/6  │
  │                     de 250 pases              │ ✓ Elegir diseño            │
  │  ● 140 confirmados  ● 20 no asisten           │ ✓ Agregar portada          │
  │  ○ 90 pendientes                              │ ○ Agregar ubicación  →     │
  │  Fecha límite: 15 may 2027 · faltan 193 días  │ ○ Publicar           →     │
  │                                               ├────────────────────────────┤
  │  Franja de StatTiles (horizontal):            │ Compartir tu invitación    │
  │  62/90 grupos respondieron · 12 sin abrir ·   │ [Copiar enlace] [QR]       │
  │  8 por enviar · 3 por revisar · 6 niños       │ [WhatsApp]                 │
  ├──────────────────────────────────────────────┴────────────────────────────┤
  │ Actividad reciente                                    [Ver todas →]       │
  │ ┌ Familia Pérez confirmó 2 de 3 · hace 2 h                               ┐│
  │ │ "¡Ahí estaremos, felicidades!"  (Fraunces itálica)                     ││
  │ └────────────────────────────────────────────────────────────────────────┘│
  │ Por etiqueta: Novia 72/120 · Novio 58/100 · Amigos 10/30                  │
  └───────────────────────────────────────────────────────────────────────────┘
M  Orden: EventCover compacto (alto 280) → anillo → franja de StatTiles deslizable →
   Próximos pasos (si incompleto) → Compartir → Actividad → Por etiqueta. EventNav abajo.
```
- "Próximos pasos" desaparece cuando todo está completo y el evento está publicado; se reemplaza por "Compartir".
- Borrador: `Banner` "Tu invitación aún no está publicada" + botón `celebrate` "Publicar".
- No habilitado: en el diálogo de publicación (P-16).
- Pausado: `Banner` warning "Pausada: tus invitados no pueden verla" + "Reanudar".
- Realizado: la cuenta regresiva se sustituye por "¡Fue un día inolvidable!" y el anillo muestra el resultado final.
- **Vacío (sin invitados):** el anillo se reemplaza por `EmptyState` compacto "Aún no hay invitados" + "Agregar invitados" / "Importar lista".
- **Carga:** cover skeleton + anillo skeleton. Cada StatTile navega a P-11 con el filtro correspondiente.

### P-09 Editor de invitación

```
D ┌─────────────────────────── Barra: ← Boda Mariana y Luis · Invitación ── [Vista previa ↗] [Guardar cambios] ┐
  ├──────────────── Inspector 420 px ───────────────┬──────────────── Lienzo (paper con textura) ─────────────┤
  │ [Diseño] [Secciones] [Fotos]                    │                                                          │
  │                                                 │                 ┌──────────────┐                         │
  │ SECCIONES                                       │                 │ PhoneFrame    │  [📱 Móvil][🖥 Escritorio]│
  │ ⠿ Portada            ● completa     (fija)      │                 │ (render real  │                         │
  │ ⠿ Anfitriones        ● completa   [on] ↑ ↓      │                 │  de la plantilla│                       │
  │ ⠿ Fecha              ● completa   [on] ↑ ↓      │                 │  con el contenido│                     │
  │ ⠿ Cuenta regresiva   ● completa   [on] ↑ ↓      │                 │  del evento)   │                         │
  │ ⠿ Historia           ○ incompleta [off] ↑ ↓     │                 └──────────────┘                         │
  │ ⠿ Programa  …                                    │   Al seleccionar una sección, la vista previa se desplaza│
  │ ⠿ Confirmación       ● completa   [on] ↑ ↓      │   a ella y la resalta con un contorno champagne.          │
  └─────────────────────────────────────────────────┴──────────────────────────────────────────────────────────┘
M  Barra superior con "Editar | Vista previa" (segmented control). "Editar" muestra la lista; tocar una
   sección abre su inspector como pantalla apilada con "← Secciones". Barra de guardado fija abajo.
```

**Pestaña Diseño:** plantilla actual (miniatura + "Cambiar" → P-07) · Paleta (tarjetas con 4–5 muestras de color, nombre) · "Personalizar acento" (`ColorInput` + aviso de contraste y botón "Usar versión accesible") · Combinación tipográfica (3 `RadioCard` con muestra de nombres en la fuente) · Interruptores del tema (ornamentos, portada B/N en Elegant).

**Inspectores por sección** (campos según `docs/database/schema.md` §4.9 y tablas relacionadas):

| Sección | Campos del inspector |
|---|---|
| Portada | Título* (nombres), subtítulo, frase, foto de portada (elegir de biblioteca), mensaje de cierre (UX-03) |
| Anfitriones | Lista repetible: rol* (con sugerencias por tipo: "Padres de la novia", "Mis padrinos"…) + nombres*; máx. 12; reordenar |
| Historia | Título, texto (contador 2000), hitos (fecha + texto, máx. 10) |
| Fecha | Muestra la fecha del evento (no editable aquí: enlace "Cambiar en Ajustes"), nota opcional |
| Cuenta regresiva | Mensaje el día del evento, mensaje posterior |
| Programa | Lista de actividades: hora*, título*, descripción, ubicación (select de ubicaciones); máx. 15; ordenadas por hora automáticamente |
| Ubicación | Introducción; lista de lugares: nombre*, dirección*, enlace de Google Maps, enlace de Waze, indicaciones; ayuda "¿Cómo obtengo el enlace?" (desplegable con 3 pasos) |
| Vestimenta | Código (RadioCards: Formal, Etiqueta, Cóctel, Casual elegante, Otro), descripción, colores sugeridos / reservados (`ColorInput` múltiple con nombre) |
| Galería | Título; fotos seleccionadas con orden (subir/bajar) y alt; contador "12 de 20" |
| Regalos | Introducción; mesas de regalos (nombre*, URL*); cuentas bancarias (titular*, banco*, CLABE o cuenta) con nota fija "Solo se muestran en los enlaces personales de tus invitados"; texto de lluvia de sobres |
| Confirmación | Introducción; recordatorio de fecha límite (enlace a Ajustes); interruptores "Pedir restricciones alimentarias", "Permitir mensaje para los anfitriones" |

- **Estados:** sin plantilla → el lienzo muestra `EmptyState` "Elige un diseño para empezar" + botón; guardando; guardado (toast); error de validación por campo; conflicto de versión (ver UF-A2); viewer → inspector en solo lectura con aviso.

### P-10 Fotografías (biblioteca)

```
M  Fotografías                     18,4 de 60 MB ▓▓▓░░░░
   [ Subir fotos ]
   ┌────┐┌────┐┌────┐      Rejilla 3 col (M) / 6 col (D), cuadrados con object-fit cover
   │ ★  ││ G3 ││    │      Insignias: ★ Portada · G3 = posición en galería
   └────┘└────┘└────┘      Tocar → hoja: vista grande, alt, "Usar como portada",
                           "Agregar a la galería", "Eliminar"
```
- **Vacío:** "Sube las fotos de tu sesión" + `FileDrop`. **Subiendo:** tarjetas con progreso por archivo. **Cuota llena:** `InlineAlert` "Llegaste al límite de 60 MB. Elimina fotos para subir nuevas."

### P-11 Invitados (lista de grupos)

```
D ┌ EventCover compacto + EventNav ───────────────────────────────────────────────────────────┐
  │ Invitados   90 grupos · 250 pases          [Importar] [Exportar] [+ Agregar grupo]         │
  │ [🔍 Buscar por grupo o invitado          ]                                                 │
  │ [Todos 90] [Pendientes 28] [Parciales 6] [Respondieron 56] [Por enviar 8] [Sin abrir 12]   │
  │ [Etiqueta ▾] [Orden: Nombre ▾]                                                             │
  ├────────────────────────────────────────────────────────────────────────────────────────────┤
  │ Familia Hernández López   Novia   ●●○○ 2/4   ⚠ Pendiente   ✓Enviado 👁Abierto   [WA][⋯]   │
  │   Roberto Hernández · Lucía López                                                          │
  │ Andrea Ruiz               Amigos  ●● 2/2     ✓ Confirmado  ✓Enviado 👁Abierto   [WA][⋯]   │
  └────────────────────────────────────────────────────────────────────────────────────────────┘
M  Cada grupo es una tarjeta: nombre (subtitle), etiqueta (chip), estado (badge), pases en puntos,
   nombres en body-sm, fila inferior de iconos: WhatsApp · Copiar · QR · ⋯ . Botón flotante "+".
```
- `⋯`: Editar · Registrar respuesta · Copiar enlace · Ver QR · Marcar como enviado / no enviado · Regenerar enlace (`ConfirmDialog`: "El enlace anterior dejará de funcionar") · Eliminar.
- Puntos de pases: ● confirmado (success), ✕ no asiste (danger), ○ pendiente/libre.
- Tocar el grupo → P-12 (hoja lateral en D, pantalla en M).
- **Vacío:** "Agrega a tus invitados" con dos opciones grandes: "Agregar un grupo" / "Importar desde Excel (CSV)". **Sin resultados de filtro:** "Ningún grupo coincide" + "Limpiar filtros". **Carga:** 8 filas skeleton. Paginación "Cargar más" de 50 en 50.
- Modo envío en serie (UF-A5): barra inferior persistente con el grupo actual.

### P-12 Detalle de grupo

```
Hoja (D 480 px / M pantalla):
  Familia Hernández López                         [Editar]
  Novia · +52 55 1234 5678
  Pases 4 · Confirmados 3 · No asisten 0 · Libres 1
  ── Invitados ───────────────────────────
  Roberto Hernández        ✓ Confirmado
  Lucía López              ✓ Confirmado  · Vegetariana
  Diego Hernández (acomp.) ✓ Confirmado
  ── Enlace personal ─────────────────────
  tudominio.com/i/Xk3…  [Copiar] [QR] [WhatsApp]
  Enviado 12 ene · Abierto 3 veces · última 14 ene
  ── Mensaje ─────────────────────────────
  "¡Felicidades!"
  ── Historial ───────────────────────────
  14 ene · Invitado confirmó 3 de 4
  ── Notas internas ──────────────────────
  "Mesa cerca de los abuelos"
  [Registrar respuesta]                [⋯]
```
- **Editar:** formulario del grupo (UF-A4) con validación de pases vs confirmados ("No puedes asignar menos pases que personas confirmadas (3)").

### P-13 Importar CSV

Pasos en pantalla única con `Stepper` visual:
1. **Prepara tu archivo:** explicación con tabla de ejemplo, botón "Descargar plantilla", nota "Si usas Excel, guárdalo como CSV UTF-8".
2. **Sube el archivo:** `FileDrop` (1 MB, .csv).
3. **Revisa:** si hay errores → lista "Fila 12: los pases (2) son menos que los invitados del grupo (3)" + "Subir archivo corregido"; si no → resumen "Se crearán 85 grupos y 212 invitados (250 pases)" + advertencias plegables ("3 grupos tienen el mismo nombre que grupos existentes") + botón "Importar".
4. **Listo:** ilustración, resumen, "Ver invitados importados".
- **Estados:** validando (`loading` con "Revisando tu archivo…"), error de formato general, éxito.

### P-14 Confirmaciones

Pestañas: **Respuestas** · **Por revisar (3)** (esta solo si la confirmación abierta está o estuvo activa).

```
Respuestas
  [Todas] [Con mensaje] [Con restricciones alimentarias]        [Exportar CSV]
  ┌ hoy ───────────────────────────────────────────────────────────────┐
  │ Familia Pérez · confirmó 2 de 3 · 14:05                            │
  │ "¡Ahí estaremos!"                                                  │
  │ Lucía: vegetariana                                       [Ver grupo]│
  └────────────────────────────────────────────────────────────────────┘
Por revisar
  ┌──────────────────────────────────────────────────────────────┐
  │ Carlos Méndez · 2 personas · Asistirá · +52 55…               │
  │ "Soy compañero de Luis"                                       │
  │ ⚠ Parecido a: "Carlos M." (grupo existente)                   │
  │ [Aprobar como grupo nuevo] [Agregar a grupo…] [Rechazar]      │
  └──────────────────────────────────────────────────────────────┘
```
- **Vacío (respuestas):** "Aún no hay respuestas. Comparte tu invitación para empezar a recibirlas" + "Ir a invitados". **Vacío (por revisar):** "No hay solicitudes pendientes".

### P-15 Ajustes del evento

Secciones en una sola página con índice lateral (D) / acordeones (M):
1. **General:** nombre interno, fecha y hora, zona horaria, enlace general (slug editable solo en borrador; si no, texto fijo con candado "El enlace no puede cambiar después de publicar").
2. **Confirmaciones:** fecha límite (`DateTimeInput`), confirmación abierta (switch + máximo de personas), campos opcionales (alimentación, mensaje).
3. **WhatsApp:** editor del mensaje con chips de variables y vista previa en burbuja; "Restablecer texto sugerido".
4. **Publicación:** estado actual, habilitación ("Activa hasta 30 jun 2027" / "Pendiente de activación: contáctanos"), botones Publicar/Pausar/Reanudar.
5. **Zona de riesgo** (owner): Archivar evento · Eliminar evento (`ConfirmDialog` con nombre tipeado).
- Cada sección guarda por separado ("Guardar" por bloque) con toast.

### P-16 Diálogo de publicación

```
Publicar tu invitación
  ✓ Diseño elegido
  ✓ Fecha y hora
  ✗ Al menos una ubicación            [Agregar →]
  ✓ Fecha límite para confirmar
  ⏳ Activación de tu evento           Pendiente · [Contactar]
  [Cancelar]   [Publicar] (deshabilitado hasta completar)
```
Éxito → contenido del diálogo cambia a celebración: destello champagne, "¡Tu invitación está publicada!", enlace general con Copiar / WhatsApp / QR, "Ir a invitados para enviar los enlaces personales".
El canal "Contactar" muestra el medio de ventas (pendiente de definir: WhatsApp/correo del equipo; ver UX-01).

### P-17 Organización

- **Datos:** nombre de la organización (owner edita).
- **Miembros (owner):** lista con avatar (iniciales), nombre, correo, rol (select), "Tú" marcado; invitaciones pendientes con vencimiento y acciones; botón "Invitar". Roles explicados en `RadioCard`: Propietario ("Control total, incluida la eliminación"), Editor ("Edita eventos, invitados e invitaciones"), Lector ("Solo consulta").
- **Errores:** "La organización debe tener al menos un propietario".

### P-18 Mi perfil
Hoja con nombre, correo (solo lectura), "Cambiar contraseña" (envía enlace), "Cerrar sesión".

### P-19 Aceptar invitación
Tarjeta centrada: "Mariana te invitó a colaborar en **Boda Mariana y Luis** como **Editor**" + "Aceptar invitación". Estados: requiere iniciar sesión (botones Iniciar sesión / Crear cuenta con el correo prellenado), correo distinto ("Esta invitación es para ma•••@gmail.com"), expirada, ya aceptada.

### P-20 Operador
Interfaz utilitaria (excepción consciente al estilo editorial): buscador, tabla con Organización · Correo del owner · Evento · Estado · Habilitación · Acción; hoja "Habilitar" con switch, vigencia y referencia.

### P-21 Vista previa
Renderiza la invitación real a pantalla completa con un `Banner` fijo superior "Vista previa · así la verán tus invitados" + selector "Como invitado de: [Grupo de ejemplo ▾]" (simula saludo y pases con un grupo real o ficticio) + "Volver al editor". Formulario de confirmación deshabilitado con aviso.

---

## Invitación pública

### I-01 / I-02 Invitación
Estructura y bloques: `invitation-themes.md` §1 y §5. Especificación de layout común:

```
M (390)                                   D (≥1024)
┌───────────────────────┐                 ┌─────────────────────────────────────────────┐
│ PORTADA 100svh        │                 │ PORTADA a sangre completa 100svh            │
├───────────────────────┤                 ├─────────────────────────────────────────────┤
│ Saludo personal (I-01)│                 │ fondo decorado del tema                     │
│ Anfitriones           │                 │        ┌──────── 640 px ────────┐           │
│ Fecha                 │                 │        │ secciones en columna   │           │
│ Cuenta regresiva      │                 │        │ (mismo orden)          │           │
│ Historia              │                 │        └────────────────────────┘           │
│ Programa              │                 │                                             │
│ Ubicación             │                 │                                             │
│ Vestimenta            │                 │                                             │
│ Galería               │                 │  Galería y Ubicaciones pueden extenderse    │
│ Regalos               │                 │  a 960 px (2 columnas de tarjetas)          │
│ Confirmación          │                 │                                             │
│ Cierre                │                 │                                             │
└───────────────────────┘                 └─────────────────────────────────────────────┘
     [Programa · Ubicación · Confirmar]  ← navegación flotante (M y D)
```
- **Carga:** el *shell* (fondo, tipografías) se prerenderiza; el contenido llega por streaming con un esqueleto de portada en colores del tema neutro del producto (no hay "pantalla de carga" decorativa).
- **Metadatos:** `<title>` = título de portada; OG con imagen de portada; `noindex`.

### I-03 Enlace no válido · I-04 No disponible · 404
Pantalla neutra con el estilo del producto (paper + Fraunces), sin datos del evento: icono de sobre, mensaje (ver UF-P5), sin enlaces al panel salvo un pie discreto de la marca.

### I-05 Confirmación enviada · I-06 Periodo cerrado
Estados de la sección de confirmación (UF-P2, UF-P3), con la estética del tema.

---

## Decisiones de UX (aprobadas 2026-11-03)

Se aprobaron todas las recomendaciones. **UX-01** resuelta el 2026-11-03: marca **getinvite**, lema "la ocasión lo amerita", logotipo en `docs/ux/logo.jpg`. El canal de contacto de ventas sigue pendiente y se configurará sin tocar código.

| ID | Pregunta | Decisión |
|---|---|---|
| **UX-01** | Nombre comercial, logotipo y canal de contacto de ventas (para "Contáctanos para activar" y el pie de la invitación) | **Resuelta:** getinvite (logotipo en `docs/ux/logo.jpg`). Canal de ventas: pendiente, configurable |
| **UX-02** | Plantillas = 3 conceptos (`romantic`, `elegant`, `celebration`) con 2 disponibles por tipo, en lugar de 4 plantillas | Aprobar; actualizar el catálogo de `seed-data.md` y `folder-structure.md` |
| **UX-03** | Mensaje de cierre editable (`closingMessage` en el contenido de Portada; sin cambios de tablas) | Aprobar |
| **UX-04** | Botón "Agregar a mi calendario" (`.ics` generado en servidor) en Fecha y tras confirmar. **No está en la especificación aprobada** | Incluirlo: alto valor, bajo costo (Route Handler sin dependencias). Requiere tu aprobación como ampliación de alcance. **Implementado en C-4 (2026-12-14)**, ver `invitation-engine.md` §8 |
| **UX-05** | Pie "Invitación creada con getinvite" en todas las invitaciones | Mantenerlo discreto (comercial); evaluar ocultarlo como beneficio de un plan futuro |
| **UX-06** | Ruta `/…/[eventId]/responses` en lugar de `/open-rsvp` | Aprobar |
