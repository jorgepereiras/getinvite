# Temas de invitación

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Tres conceptos visuales iniciales. Cada concepto es una **plantilla** (código en `src/templates/<id>/`) con tokens de tema (`design-system.md` §10), paletas preset y reglas de composición. El organizador personaliza **paleta, acento, fotografías y contenidos**; la composición la define la plantilla.

## 0. Plantillas propuestas y su relación con S-02

| Plantilla (`templates.id`) | Concepto | Tipos de evento |
|---|---|---|
| `romantic` | Romantic | `wedding` |
| `elegant` | Elegant | `wedding`, `xv` |
| `celebration` | Celebration | `xv` |

Resultado: **2 plantillas disponibles por tipo** (boda: Romantic, Elegant; XV: Elegant, Celebration), como pide S-02, pero con **3 plantillas** en lugar de 4. Aprobado en **UX-02**: el catálogo de `docs/database/seed-data.md` §2 y `docs/architecture/folder-structure.md` ya están actualizados.

## 1. Estructura común de la invitación

> Actualización ADR-028 (2026-11-04): el motor usa 13 tipos de sección. Los bloques de esta tabla corresponden a `hero`, `intro` (nuevo), `couple_or_host`, `event_details`, `story`, `countdown`, `schedule`, `location`, `dress_code`, `gallery`, `gift_registry`, `rsvp` y `footer`. El Cierre ahora es una sección configurable, siempre última.

Orden por defecto (configurable salvo Portada y Cierre):

| # | Bloque (petición de diseño) | Secciones del modelo | Notas |
|---|---|---|---|
| 1 | **Portada emocional** | `cover` | Siempre primera (RN-24). Altura 100 svh |
| 2 | Saludo personalizado | — (contexto del enlace) | Solo en enlace personalizado: "Familia Hernández López · 4 pases" |
| 3 | **Información del evento** | `hosts`, `story`, `date`, `dress_code` | Se muestran como secciones independientes |
| 4 | **Cuenta regresiva** | `countdown` | |
| 5 | **Programa** | `schedule` | |
| 6 | **Ubicaciones** | `location` | |
| 7 | **Galería** | `gallery` | |
| 8 | **Regalos** | `gifts` | Datos bancarios solo en enlace personalizado (D-06) |
| 9 | **Confirmación de asistencia** | `rsvp` | |
| 10 | **Cierre** | — (pie fijo de la plantilla) | Siempre último; no configurable como sección. Texto: `cover.content.closingMessage` (opcional, ver UX-03) o el texto por defecto de la plantilla; repite monograma/nombres y fecha |

Orden por defecto de secciones al crear el evento: `cover`, `hosts`, `date`, `countdown`, `story`, `schedule`, `location`, `dress_code`, `gallery`, `gifts`, `rsvp`.

### 1.1 Elementos fijos de la experiencia pública
- **Navegación flotante** (aparece tras salir de la portada): pastilla inferior con 3 accesos — "Programa", "Ubicación", "Confirmar" (este último con color de acento). Se oculta al desplazarse hacia abajo y reaparece al subir. Solo se muestran accesos a secciones visibles.
- **Pie de marca**: "Invitación creada con getinvite" con el monograma, en `caption`, color `text-muted`, discreto (UX-05).
- **Sin música**, sin pantallas de carga artificiales, sin "toca para abrir" obligatorio (lo único que se pide al invitado es desplazarse).

### 1.2 Comportamiento móvil común
- Diseño de referencia 390 px; todo en una columna; márgenes laterales 20 px.
- Portada a 100 svh con indicador de desplazamiento animado (desactivado con reduce motion).
- Imágenes: `800 px` WebP en móvil, `1600 px` desde `md` (loader de `next/image`, ADR-011); portada con `priority` (LCP), resto `lazy`.
- Botones de acción a ancho completo, alto 52 px.
- Escritorio (`lg+`): columna de 640 px centrada como "pliego" sobre un fondo con la textura/decoración del tema; la portada sí ocupa todo el ancho.

### 1.3 Presupuesto de rendimiento
- Máximo **3 familias tipográficas** por tema (display, acento opcional, texto), subconjunto latino, `display: swap`.
- Decoraciones en **SVG inline** (< 8 KB por tema) o CSS; sin imágenes decorativas rasterizadas.
- JS de cliente limitado a: cuenta regresiva, formulario RSVP, lightbox de galería, registro de apertura, navegación flotante.

---

## 2. Concepto **Romantic** (bodas)

**Idea:** papelería de boda en jardín al atardecer. Suave, luminoso, íntimo. Caligrafía en los nombres, serif clásica, flores de línea fina.

### 2.1 Paleta
Preset por defecto: **Rosa empolvado**.

| Token | Rosa empolvado | Salvia | Terracota | Lavanda |
|---|---|---|---|---|
| `--inv-bg` | `#FBF6F2` | `#F6F7F2` | `#FBF4EE` | `#F8F6FB` |
| `--inv-surface` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--inv-surface-alt` | `#F4E9E4` | `#E9EDE3` | `#F3E2D6` | `#ECE7F3` |
| `--inv-text` | `#3B2A2A` | `#2C3328` | `#3A2620` | `#2E2738` |
| `--inv-text-muted` | `#76615F` | `#5E6858` | `#76574B` | `#685F75` |
| `--inv-accent` | `#94474F` | `#55694F` | `#9A4A2C` | `#644E86` |
| `--inv-accent-contrast` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--inv-decor` | `#D4A9A3` | `#A9B89E` | `#D9A587` | `#B9A8D3` |
| `--inv-line` | `#EAD9D2` | `#DCE2D4` | `#EBD3C4` | `#E0D8EA` |

### 2.2 Tipografía
| Rol | Familia | Uso |
|---|---|---|
| Display | **Cormorant Garamond** 500/600 + itálica 500 | Títulos de sección (itálica), fecha, cifras de la cuenta regresiva |
| Acento | **Pinyon Script** 400 | Solo nombres en portada y cierre (≥ 44 px móvil / 72 px escritorio) y el "&" |
| Texto | **Nunito Sans** 400/600 | Párrafos, formularios, botones |

Escala: nombres 48/56 → 80/88 (`lg`); títulos de sección 34/40 itálica; cuerpo 17/28; etiquetas 13 px mayúsculas con espaciado 0.18em.

### 2.3 Espaciado
- `--inv-section-space`: 72 px móvil / 112 px escritorio. Mucho aire; una idea por pantalla.
- Bloques de texto centrados, ancho máx. 34 em.
- `--inv-radius`: 20 px (tarjetas), botones pastilla (999 px).

### 2.4 Tratamiento fotográfico
- Portada: foto a sangre completa con velo cálido (`--inv-overlay`: degradado de `rgba(59,42,42,0)` a `rgba(59,42,42,0.55)` en el tercio inferior); nombres en blanco sobre el velo.
- Galería: fotos con esquinas redondeadas 16 px, composición "collage" alternando 1 grande + 2 pequeñas; ligera viñeta cálida por CSS (`filter: saturate(.95) sepia(.06)`).
- Sin portada: fondo `surface-alt` con ramo de línea fina centrado y nombres en `--inv-text`.

### 2.5 Botones
- Primario: pastilla, fondo `accent`, texto `accent-contrast`, Nunito Sans 600 16 px, alto 52 px, sombra suave tintada del acento.
- Secundario: pastilla con borde 1.5 px `accent` y texto `accent`.
- Opción RSVP (Asistiré / No podré): tarjetas-botón con corazón de línea; seleccionado = relleno `accent` y corazón relleno.

### 2.6 Tarjetas
- Fondo `surface`, borde 1 px `line`, radio 20 px, padding 24 px; ornamento pequeño (hoja) centrado sobre el título.
- Tarjetas de ubicación con ilustración de línea del tipo de lugar (iglesia/salón/jardín) opcional.

### 2.7 Elementos decorativos
- Ramas y flores de línea fina (SVG, trazo 1 px, color `decor`) en esquinas de la portada y como separadores entre secciones.
- Filete con corazón central entre secciones.
- Monograma: iniciales en Pinyon Script dentro de un aro fino (cierre y favicon de la página).

### 2.8 Comportamiento móvil específico
- Portada: nombres en dos líneas con "&" en línea propia; fecha en mayúsculas espaciadas bajo los nombres.
- Cuenta regresiva: 4 cifras en fila (días · horas · min · seg) en Cormorant 40 px; si no caben (< 360 px), 2×2.
- Galería: carrusel deslizable con imán (`scroll-snap`) a 85 % del ancho, mostrando parte de la siguiente foto.

---

## 3. Concepto **Elegant** (bodas y eventos formales; también XV formales)

**Idea:** invitación de etiqueta: alto contraste, tipografía didona, filetes dorados, composición simétrica y sobria. Funciona en modo oscuro (noche) o claro (marfil).

### 3.1 Paleta
Preset por defecto: **Noche y oro** (oscuro).

| Token | Noche y oro | Marfil y negro | Esmeralda | Azul medianoche |
|---|---|---|---|---|
| `--inv-bg` | `#121417` | `#F7F4EE` | `#0E2A25` | `#0E1626` |
| `--inv-surface` | `#1B1E23` | `#FFFFFF` | `#143630` | `#152036` |
| `--inv-surface-alt` | `#16191D` | `#EFEAE0` | `#11302A` | `#121B2E` |
| `--inv-text` | `#F2EDE3` | `#161616` | `#F1EEE4` | `#EEF0F4` |
| `--inv-text-muted` | `#B8B0A1` | `#5A564F` | `#B7C2B9` | `#AEB6C6` |
| `--inv-accent` | `#C9A862` | `#161616` | `#D2B26E` | `#CDB077` |
| `--inv-accent-contrast` | `#121417` | `#FFFFFF` | `#0E2A25` | `#0E1626` |
| `--inv-decor` | `#A88A4E` | `#B0924F` | `#B89657` | `#B39A68` |
| `--inv-line` | `#2C3036` | `#DDD6C8` | `#21463F` | `#24304A` |

### 3.2 Tipografía
| Rol | Familia | Uso |
|---|---|---|
| Display | **Bodoni Moda** 400/500 (variable `opsz`) | Nombres, títulos de sección, fecha |
| Acento | — (sin script; se usa Bodoni itálica) | |
| Texto | **Jost** 300/400/500 | Párrafos; etiquetas en mayúsculas con espaciado 0.24em |

Escala: nombres 44/48 → 76/80, mayúsculas espaciadas para el evento ("BODA"); títulos 28/34 en mayúsculas 0.12em; cuerpo 16/28 Jost 400 (300 nunca para texto < 20 px).

### 3.3 Espaciado
- `--inv-section-space`: 80 px móvil / 128 px escritorio.
- Composición simétrica centrada; marcos rectangulares con doble filete.
- `--inv-radius`: 2 px (casi recto); botones rectangulares.

### 3.4 Tratamiento fotográfico
- Portada: foto en **blanco y negro** opcional (interruptor en el editor; por defecto color con velo oscuro 0→0.65); marco interior de doble filete dorado a 16 px del borde.
- Galería: rejilla regular 2 columnas (móvil) / 3 (`md+`), proporción 4:5, sin redondeo, separación 4 px; hover/press: leve zoom 1.02.
- Sin portada: fondo `bg` con monograma grande en Bodoni dentro de un marco dorado.

### 3.5 Botones
- Primario: rectángulo, fondo `accent`, texto `accent-contrast`, Jost 500 15 px mayúsculas 0.16em, alto 52 px.
- Secundario: borde 1 px `accent`, texto `accent`, mismas medidas.
- Opción RSVP: tarjetas con borde fino; seleccionada = borde 2 px `accent` + marca ✓ en esquina.

### 3.6 Tarjetas
- Fondo `surface`, borde 1 px `line`, doble filete interior `decor` (pseudo-elemento), radio 2 px, padding 28 px.
- Títulos de tarjeta en mayúsculas espaciadas con filete corto debajo.

### 3.7 Elementos decorativos
- Filetes dorados horizontales con rombo central.
- Esquineras art déco minimalistas en la portada y el cierre.
- Monograma en Bodoni dentro de un rombo.

### 3.8 Comportamiento móvil específico
- Portada: tipo de evento ("NUESTRA BODA" / "MIS XV AÑOS") en mayúsculas espaciadas arriba, nombres centrados, fecha en formato `14 · 06 · 2027`.
- Cuenta regresiva: cifras Bodoni 44 px separadas por filetes verticales; etiquetas en mayúsculas 11 px.
- Galería: rejilla 2 columnas; lightbox a pantalla completa con fondo `bg`.

---

## 4. Concepto **Celebration** (XV años)

**Idea:** fiesta luminosa y glamorosa para una quinceañera: color vivo pero refinado, brillo dorado, composición dinámica con capas, formas de arco y confeti sutil. Joven sin ser infantil.

### 4.1 Paleta
Preset por defecto: **Fucsia**.

| Token | Fucsia | Lila | Azul cielo | Champagne | Esmeralda |
|---|---|---|---|---|---|
| `--inv-bg` | `#FFF7FA` | `#FAF7FE` | `#F5F9FD` | `#FBF8F2` | `#F4FAF7` |
| `--inv-surface` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--inv-surface-alt` | `#FCE4EF` | `#EDE3FA` | `#DDEBF8` | `#F2E8D5` | `#DDF0E7` |
| `--inv-text` | `#2A1730` | `#24183A` | `#14263A` | `#2E2416` | `#123027` |
| `--inv-text-muted` | `#6E5672` | `#62567A` | `#4E6177` | `#6E604B` | `#4D6A5F` |
| `--inv-accent` | `#A8195F` | `#6A3BA6` | `#1F5C99` | `#7D5F2C` | `#0E6B4E` |
| `--inv-accent-contrast` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--inv-decor` | `#E7B04B` | `#D9B35A` | `#D8B866` | `#C9A45C` | `#D4B25E` |
| `--inv-line` | `#F3D3E2` | `#E1D4F3` | `#CFE0F2` | `#E8DCC5` | `#CDE6DA` |

### 4.2 Tipografía
| Rol | Familia | Uso |
|---|---|---|
| Display | **DM Serif Display** 400 + itálica | Títulos de sección, fecha, cifras |
| Acento | **Sacramento** 400 | Nombre de la quinceañera en portada y cierre (≥ 52 px móvil) |
| Texto | **Outfit** 400/500/600 | Párrafos, botones, formularios |

Escala: nombre 56/60 → 96/100; "Mis XV años" en DM Serif itálica 28 px; títulos de sección 32/38; cuerpo 17/28.

### 4.3 Espaciado
- `--inv-section-space`: 64 px móvil / 104 px escritorio; ritmo más dinámico, secciones alternan `bg` y `surface-alt` con bordes superiores en **arco** (SVG de 24 px de alto).
- `--inv-radius`: 24 px tarjetas; botones pastilla.

### 4.4 Tratamiento fotográfico
- Portada: foto de la quinceañera recortada en **arco** (ventana con parte superior semicircular) sobre fondo `surface-alt`, con destellos dorados SVG alrededor; nombre superpuesto parcialmente al borde inferior del arco.
- Galería: mosaico "polaroid" con leve rotación alterna (±2°) en móvil desactivada si reduce motion; sombra suave; marco blanco 8 px.
- Sin portada: arco relleno con degradado `accent`→`decor` al 20 % y estrella/corona de línea.

### 4.5 Botones
- Primario: pastilla, fondo `accent`, texto blanco, Outfit 600 16 px, alto 52 px, brillo sutil al presionar (destello de 300 ms; sin animación con reduce motion).
- Secundario: pastilla con fondo `surface-alt` y texto `accent`.
- Opción RSVP: tarjetas grandes con emoji-icono de línea (✓ / ✕ dibujados), seleccionada con relleno `accent`.

### 4.6 Tarjetas
- Fondo `surface`, sin borde, radio 24 px, sombra `0 12px 32px -16px` tintada del acento, padding 24 px; etiqueta superior tipo "pastilla" (`surface-alt` + texto `accent`).

### 4.7 Elementos decorativos
- Confeti y destellos SVG estáticos (máx. 12 piezas por sección) en `decor` y `accent` al 40 %.
- Corona/tiara de línea fina sobre el nombre en la portada (opcional por interruptor en el editor).
- Separadores ondulados/arco entre secciones.

### 4.8 Comportamiento móvil específico
- Portada: arco con la foto ocupando 70 % del alto visible; nombre en Sacramento sobre el borde inferior; "Mis XV años" y fecha debajo.
- Cuenta regresiva: tarjetas individuales por unidad (días, horas, minutos, segundos) en fila deslizable si < 360 px.
- Galería: carrusel de polaroids con `scroll-snap`.

---

## 5. Especificación de bloques de la invitación (común a los temas)

Cada plantilla implementa estos bloques con su estética; el **contenido y comportamiento** es igual en las tres.

### 5.1 Portada (`cover`)
```
┌───────────────────────────────┐
│ [decoración superior]         │
│        NUESTRA BODA           │  label (tipo de evento)
│                               │
│        Mariana                │  display/acento
│           &                   │
│          Luis                 │
│                               │
│   SÁBADO 14 · JUNIO · 2027    │  fecha (zona del evento)
│   frase opcional              │
│                               │
│            ⌄                  │  indicador de desplazamiento
└───────────────────────────────┘   100 svh, foto de portada si existe
```
- Título = `cover.content.title`; subtítulo y frase opcionales.
- En enlace personalizado, inmediatamente después: **tarjeta de saludo** "Querida Familia Hernández López · Hemos reservado **4 lugares** para ustedes" + botón secundario "Confirmar asistencia" (ancla a RSVP).

### 5.2 Anfitriones (`hosts`)
Lista de bloques `rol` (label) + nombres (display tamaño md). Dos columnas en `md+` si hay ≥ 4 bloques.

### 5.3 Historia (`story`)
Título + texto (párrafos con saltos de línea) + línea de tiempo vertical de hitos (fecha en display pequeño, texto en cuerpo).

### 5.4 Fecha (`date`)
Bloque calendario: día de la semana, número grande, mes y año, hora "18:00 h" y zona ("Hora del centro de México") + nota. Botón **"Agregar a mi calendario"** (descarga `.ics` generado en servidor, sin datos del grupo) — ver UX-04.

### 5.5 Cuenta regresiva (`countdown`)
- Antes del evento: días/horas/minutos/segundos (segundos solo `md+` o si caben).
- El día del evento: `zeroMessage` ("¡Hoy es el gran día!").
- Después: `afterMessage` ("Gracias por acompañarnos") o se oculta si no hay mensaje.
- Accesible: texto oculto con la fecha completa; sin `aria-live`.

### 5.6 Programa (`schedule`)
Línea de tiempo vertical: hora (display) · título · descripción · enlace "Ver ubicación" si tiene ubicación asociada (ancla a la tarjeta de esa ubicación).

### 5.7 Ubicaciones (`location`)
Una tarjeta por lugar: nombre, dirección, indicaciones, botones **"Abrir en Google Maps"** y **"Abrir en Waze"** (solo los que tengan URL; `target="_blank" rel="noopener noreferrer"`).

### 5.8 Vestimenta (`dress_code`)
Nombre del código grande + descripción + muestras de colores sugeridos (círculos con nombre accesible) y "colores reservados" con icono de prohibido.

### 5.9 Galería (`gallery`)
Composición según el tema; toque → lightbox a pantalla completa con deslizar, cerrar con ✕/Esc, `alt` visible como pie si existe.

### 5.10 Regalos (`gifts`)
Texto introductorio; tarjetas de mesas de regalos (logo genérico + nombre + botón "Ver mesa"); en enlace personalizado, tarjeta de **datos bancarios** con botón "Copiar CLABE" (copia y muestra "Copiado"); texto de lluvia de sobres.

### 5.11 Confirmación (`rsvp`) — ver flujo detallado en `user-flows.md` UF-P2
Estados: abierto (formulario), enviado (resumen + "Modificar"), cerrado (mensaje), sin enlace personal (genérico sin RSVP abierto), RSVP abierto (formulario simple), vista previa (deshabilitado).

### 5.12 Cierre
Monograma/nombres, fecha, `closingMessage` o texto por defecto de la plantilla ("Con amor, Mariana & Luis"), y pie de marca.

## 6. Personalización disponible por tema (editor)

| Control | Romantic | Elegant | Celebration |
|---|---|---|---|
| Paleta preset | 4 | 4 | 5 |
| Acento personalizado (con validación de contraste) | ✅ | ✅ (solo presets claros/oscuros como base) | ✅ |
| Combinación tipográfica (F-06, RN-20: catálogo cerrado) | 3 combinaciones | 3 combinaciones | 3 combinaciones |

### 6.1 Catálogo tipográfico (combinaciones curadas)
El organizador elige una **combinación** (no fuentes sueltas) para garantizar armonía y legibilidad. La primera es la predeterminada y es la descrita en cada concepto.

| Tema | Combinación | Display | Acento (nombres) | Texto |
|---|---|---|---|---|
| Romantic | Jardín (pred.) | Cormorant Garamond | Pinyon Script | Nunito Sans |
| Romantic | Clásica | Playfair Display | Great Vibes | Lato |
| Romantic | Acuarela | Lora | Parisienne | Source Sans 3 |
| Elegant | Etiqueta (pred.) | Bodoni Moda | — | Jost |
| Elegant | Imperial | Cinzel | — | Montserrat |
| Elegant | Galería | Marcellus | — | Lato |
| Celebration | Gala (pred.) | DM Serif Display | Sacramento | Outfit |
| Celebration | Pop | Abril Fatface | Allura | Poppins |
| Celebration | Brillo | Fraunces | Dancing Script | Nunito |

Todas desde Google Fonts vía `next/font` (auto-hospedadas). Solo se descargan en el navegador las familias de la combinación elegida (las demás se declaran sin `preload`).
| Portada en blanco y negro | — | ✅ | — |
| Ornamentos on/off | ✅ flores | ✅ esquineras | ✅ confeti / tiara |
