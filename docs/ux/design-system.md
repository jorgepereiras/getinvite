# Sistema de diseño

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Hay **dos sistemas visuales** que comparten fundamentos (escala de espaciado, breakpoints, accesibilidad, movimiento) pero no se mezclan:
> - **Panel** (organizadores): sistema de este documento, §2–§9.
> - **Invitación** (invitados): temas por plantilla en [`invitation-themes.md`](./invitation-themes.md), construidos sobre los tokens de §10.
>
> Implementación: Tailwind CSS 4 con tokens como **CSS custom properties** declaradas en `@theme` (panel) y en un contenedor `[data-invitation-theme]` (invitación). Sin librerías de componentes (ADR-021).

## 1. Principios de diseño

1. **Editorial, no administrativo.** El panel se inspira en revistas de bodas y papelería fina: tipografía con carácter, mucho aire, fotografía del propio evento como protagonista. Se evitan rejillas de tarjetas KPI idénticas, tablas grises densas y barras de colores saturados.
2. **El evento es el héroe.** Cada pantalla del evento muestra su portada, sus nombres y su cuenta regresiva. El organizador debe sentir que está "dentro" de su boda o sus XV, no en un software.
3. **Calma y control.** Un solo color de acción principal; jerarquía clara; nunca más de una acción primaria por vista.
4. **Premium accesible.** Calidad visual alta sin sacrificar contraste, tamaño de toque ni legibilidad (WCAG 2.1 AA).
5. **Móvil primero, escritorio pleno.** Las organizadoras trabajan desde el celular; el escritorio aprovecha el espacio para vista previa en paralelo.

## 2. Marca del panel

> Marca definida el 2026-11-03 (**UX-01**): **getinvite** · lema "la ocasión lo amerita". Logotipo fuente: [`logo.jpg`](./logo.jpg).

| Elemento | Definición |
|---|---|
| Personalidad | Cálida, segura, sofisticada, cercana |
| Nombre | **getinvite**, siempre en minúsculas |
| Lema | "la ocasión lo amerita" (en el logotipo, entre puntos medios: `· la ocasión lo amerita ·`) |
| Logotipo | Monocromo: monograma "g" serif dentro de una tarjeta inclinada con esquina doblada, wordmark caligráfico "getinvite" y lema en serif. Versiones de uso: **completo** (pantallas de acceso, landing), **monograma** (favicon, barra lateral compacta, pie de invitación). Color: `--color-ink` sobre fondos claros; blanco sobre fotografías o fondos oscuros. Archivo actual en JPG de mapa de bits: se requieren versiones vectoriales (ver nota) |
| Tono de voz | Español neutro de México, tuteo, frases cortas, celebratorio sin cursilería ("¡Tu invitación ya está lista para compartirse!") |

> **Pendiente para la iteración de UI:** el logotipo existe solo como JPG con fondo blanco. Para usarlo en la web se necesitan versiones **vectoriales (SVG)** o PNG con fondo transparente: logotipo completo, solo wordmark y solo monograma. Con ellas se generan favicon, íconos de la app e imagen para compartir.

## 3. Color del panel

Tema claro únicamente en el MVP (los tokens permiten agregar modo oscuro después).

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--color-paper` | `#F7F4EF` | Fondo general (papel cálido) | — |
| `--color-surface` | `#FFFFFF` | Tarjetas, paneles, diálogos | — |
| `--color-surface-sunken` | `#EFEBE4` | Zonas hundidas, campos de búsqueda, pistas de progreso | — |
| `--color-ink` | `#1F1A17` | Texto principal | 16.4:1 sobre paper |
| `--color-ink-muted` | `#6B6158` | Texto secundario | 5.6:1 sobre paper |
| `--color-ink-subtle` | `#8F857B` | Metadatos no esenciales (≥ 14 px, nunca información crítica) | 3.4:1 → solo texto grande o decorativo |
| `--color-line` | `#E3DDD4` | Bordes y divisores | — |
| `--color-line-strong` | `#CFC6BA` | Bordes de campos | 3:1 vs surface (componente UI) |
| `--color-primary` | `#4B2142` | **Ciruela profundo**: botón primario, enlaces activos, foco | 12.9:1 con blanco |
| `--color-primary-hover` | `#3A1833` | Hover/pressed | |
| `--color-primary-soft` | `#F1E7EE` | Fondos de selección, chips activos | |
| `--color-champagne` | `#C6A15B` | Acento decorativo: anillos de progreso, filetes, iconos destacados. **Nunca texto sobre claro** | 2.3:1 (decorativo) |
| `--color-champagne-soft` | `#F5EBD7` | Fondos de destacados, banners de celebración | |
| `--color-success` | `#2F6B4F` | Confirmado, publicado | 6.3:1 sobre blanco |
| `--color-success-soft` | `#E4F0E9` | | |
| `--color-warning` | `#9A5B00` | Pendiente, por vencer | 5.4:1 |
| `--color-warning-soft` | `#FBEBD3` | | |
| `--color-danger` | `#A8261B` | No asiste, errores, acciones destructivas | 6.5:1 |
| `--color-danger-soft` | `#FBE4E1` | | |
| `--color-info` | `#2D5784` | Información, RSVP abierto por revisar | 7.0:1 |
| `--color-info-soft` | `#E3ECF6` | | |
| `--color-focus` | `#4B2142` + halo `#C6A15B` | Anillo de foco doble (2 px ciruela + 2 px champagne) | Visible sobre cualquier fondo |

Los valores de contraste de esta tabla y de `invitation-themes.md` son aproximados; se verificarán con una herramienta automática (prueba unitaria sobre los tokens) en la iteración de UI y se ajustarán los hex que no cumplan.

Reglas:
- El estado nunca se comunica solo con color: siempre icono + texto ("Confirmado", "Pendiente").
- Champagne es el "brillo" de la marca: máximo un elemento champagne relevante por vista.
- Gráficos (anillos y barras): confirmados `success`, no asisten `danger` al 70 %, pendientes `line-strong`, por revisar `info`.

## 4. Tipografía del panel

| Rol | Familia | Pesos | Uso |
|---|---|---|---|
| Display | **Fraunces** (variable, `opsz`, `SOFT 50`) | 500, 600 | Títulos de página, nombres del evento, cifras protagonistas |
| Texto/UI | **Instrument Sans** (variable) | 400, 500, 600 | Todo lo demás |
| Numérico | Instrument Sans con `font-variant-numeric: tabular-nums` | 500 | Tablas, contadores |

Ambas vía `next/font/google` (auto-hospedadas en build, subconjunto `latin`, `display: swap`).

Escala (rem con base 16 px):

| Token | Tamaño / interlineado | Familia | Uso |
|---|---|---|---|
| `display-xl` | 48/52 (móvil 36/40) | Fraunces 500 | Nombre del evento en el dashboard |
| `display-lg` | 36/42 (móvil 30/36) | Fraunces 500 | Títulos de página |
| `display-md` | 28/34 | Fraunces 500 | Cifras protagonistas, títulos de diálogo |
| `title` | 20/28 | Instrument Sans 600 | Títulos de sección |
| `subtitle` | 17/24 | Instrument Sans 500 | Subtítulos, nombres de grupo |
| `body` | 16/24 | Instrument Sans 400 | Texto general (mínimo en móvil) |
| `body-sm` | 14/20 | Instrument Sans 400 | Metadatos, ayudas de campo |
| `label` | 13/16, `letter-spacing 0.06em`, mayúsculas | Instrument Sans 600 | Etiquetas de sección ("CONFIRMACIONES") |
| `caption` | 12/16 | Instrument Sans 500 | Solo marcas de tiempo y contadores secundarios |

Inputs siempre ≥ 16 px (evita el zoom automático en iOS).

## 5. Espaciado, rejilla y forma

- **Base 4 px.** Escala: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96.
- Gutter lateral: 16 px (< 640), 24 px (640–1023), 32 px (≥ 1024).
- Ancho máximo de contenido del panel: 1200 px; formularios 640 px; texto 68 caracteres.
- Separación vertical entre bloques de una página: 32 px (móvil) / 48 px (escritorio).

| Token | Valor | Uso |
|---|---|---|
| `radius-sm` | 6 px | Chips, badges |
| `radius-md` | 10 px | Campos, botones |
| `radius-lg` | 16 px | Tarjetas, diálogos |
| `radius-xl` | 24 px | Tarjetas de evento con foto, hojas inferiores (bottom sheets) |
| `radius-full` | 999 px | Avatares, anillos, botones pastilla |

Sombras (cálidas, nunca grises puras):
- `shadow-sm`: `0 1px 2px rgb(31 26 23 / 0.06)` — tarjetas en reposo.
- `shadow-md`: `0 8px 24px -8px rgb(31 26 23 / 0.14)` — tarjetas en hover, menús.
- `shadow-lg`: `0 24px 48px -12px rgb(31 26 23 / 0.22)` — diálogos, marco del teléfono de vista previa.

## 6. Iconografía e ilustración

- Iconos de trazo 1.5 px, 20/24 px, esquinas redondeadas. Se copian los SVG necesarios del conjunto **Lucide** (licencia ISC) como componentes propios en `src/components/ui/icons/` — sin dependencia npm.
- Lista inicial (~32): calendar, clock, map-pin, users, user, user-plus, heart, gift, image, images, palette, layout, eye, eye-off, share-2, qr-code, message-circle (WhatsApp usa su glifo oficial monocromo), link, copy, check, check-circle, x-circle, help-circle, alert-triangle, upload, download, search, filter, more-horizontal, settings, log-out, sparkles, arrow-up, arrow-down, grip, trash, chevron-*.
- Ilustraciones de estados vacíos: dibujos de línea fina en champagne y ciruela (sobre, anillos, globo, ramo), estilo grabado. Se producen como SVG propios en la iteración de UI.

## 7. Movimiento

| Token | Duración / curva | Uso |
|---|---|---|
| `motion-fast` | 120 ms `ease-out` | Hover, presión |
| `motion-base` | 200 ms `cubic-bezier(.2,.7,.2,1)` | Menús, pestañas, toasts |
| `motion-slow` | 320 ms mismo | Hojas inferiores, diálogos, transición editor↔vista previa |
| `motion-celebrate` | 900 ms | Una sola vez al publicar: destello champagne en el anillo del evento |

`prefers-reduced-motion: reduce` → se eliminan desplazamientos y escalados; solo opacidad ≤ 120 ms.

## 8. Componentes reutilizables del panel

Cada componente define estados: **default, hover, focus-visible, active, disabled, loading, error** cuando aplique.

### 8.1 Acciones
| Componente | Variantes | Especificación |
|---|---|---|
| `Button` | `primary` (ciruela, texto blanco), `secondary` (borde `line-strong`, fondo surface), `ghost` (sin borde), `danger` (rojo), `celebrate` (ciruela con filete champagne; solo "Publicar") | Alto 44 px (md) / 36 px (sm, solo escritorio); radio `md`; padding 16/20; icono opcional 20 px; `loading` muestra spinner y mantiene el ancho; `disabled` opacidad 0.45 y cursor `not-allowed` |
| `IconButton` | ghost / secondary | 44×44 px; `aria-label` obligatorio; tooltip en escritorio |
| `LinkButton` | inline | Subrayado al hover, color primary |
| `SplitShareButton` | — | Botón "Compartir" con menú: Copiar enlace · WhatsApp · QR |

### 8.2 Formularios
| Componente | Especificación |
|---|---|
| `Field` | Envoltorio: `label` (siempre visible, nunca solo placeholder) + control + ayuda + error. Error: borde `danger`, icono, texto `body-sm` en `danger`, `aria-describedby`, `aria-invalid` |
| `TextInput`, `Textarea` | Alto 48 px; contador de caracteres cuando hay límite (`12/100`) |
| `Select` | `<select>` nativo estilizado |
| `DateTimeInput` | `<input type="date">` + `<input type="time">` nativos; muestra debajo la zona horaria del evento ("Hora de Ciudad de México") |
| `PhoneInput` | Prefijo fijo editable `+52` + número; normaliza a E.164 |
| `ColorInput` | Muestra + `<input type="color">` + hex; aviso de contraste en línea |
| `Switch` | Para ajustes binarios con efecto inmediato (p. ej. visibilidad de sección); rol `switch` |
| `Checkbox`, `RadioCard` | `RadioCard`: tarjeta seleccionable grande (tipo de evento, plantilla, paleta) |
| `Stepper` (numérico) | − / valor / +; para pases (1–20) |
| `SlugInput` | Prefijo `[dominio]/e/` + campo; estado de disponibilidad (comprobando / disponible ✓ / ocupado ✗ con sugerencias) |
| `FileDrop` | Zona de arrastre + botón; lista de archivos con progreso por archivo |
| `FormActions` | Barra de acciones al pie; en móvil fija abajo con fondo surface y sombra |

### 8.3 Contenido y datos
| Componente | Especificación |
|---|---|
| `EventCover` | Encabezado del evento: foto de portada con degradado inferior, nombre en Fraunces, fecha, chip de estado, cuenta regresiva compacta. Sin portada: fondo con el patrón del tema elegido |
| `EventCard` | Tarjeta "álbum" con foto 4:3, nombre, fecha, estado, mini-progreso de confirmaciones |
| `ProgressRing` | Anillo de confirmaciones: arco `success` (confirmadas), `danger` (no asisten), pista `line`; centro con cifra Fraunces y "de N" |
| `StatTile` | Cifra + etiqueta + enlace "Ver" (navega a la lista filtrada). Se agrupan en una franja horizontal, **no** en una rejilla de KPI |
| `StatusBadge` | Icono + texto: Confirmado (success), Pendiente (warning), No asiste (danger), Parcial (info), Por revisar (info), Borrador/Publicado/Pausado/Archivado |
| `ChecklistCard` | Lista de "Próximos pasos" con check, enlace a cada tarea y barra de avance |
| `ActivityFeed` | Lista tipo "tarjetas de correspondencia": nombre del grupo, acción, mensaje (cita en Fraunces itálica), tiempo relativo |
| `GroupRow` | Fila de grupo en lista: nombre, etiqueta, pases (●●○○), estado, iconos de enviado/abierto, menú de acciones. En móvil se apila como tarjeta |
| `DataList` | Lista con búsqueda, filtros en chips y ordenamiento; paginación por "Cargar más" (50) |
| `FilterChips` | Chips desplazables horizontalmente en móvil; contador por chip |
| `PhoneFrame` | Marco de teléfono para vista previa (390×844 escalado), sombra `lg` |
| `SectionListItem` | Fila de sección en el editor: asa, icono, nombre, estado (completa/incompleta), switch de visibilidad, botones subir/bajar |
| `EmptyState` | Ilustración + título Fraunces + texto + acción primaria |
| `Skeleton` | Bloques `surface-sunken` con brillo suave (sin brillo si reduce motion) |

### 8.4 Superposiciones y retroalimentación
| Componente | Especificación |
|---|---|
| `Dialog` | `<dialog>` nativo, modal, radio `lg`, foco atrapado, cierre con Esc; en móvil se presenta como hoja inferior |
| `Sheet` | Panel lateral derecho (escritorio, 480 px) / hoja inferior (móvil); para detalle de grupo y formularios rápidos |
| `ConfirmDialog` | Para acciones destructivas: título, consecuencias, campo de confirmación tipeada cuando aplica (eliminar evento) |
| `Toast` | Abajo al centro (móvil) / abajo a la derecha (escritorio); 4 s; `role="status"`; variantes success/error/info; acción "Deshacer" cuando aplique |
| `InlineAlert` | Mensajes persistentes en página (fecha límite vencida, evento no habilitado) |
| `Tooltip` | Solo complementario (nunca información imprescindible) |
| `Banner` | Franja superior de evento: "Vista previa", "Evento pausado", "Habilitación vencida" |

### 8.5 Navegación
| Componente | Especificación |
|---|---|
| `AppSidebar` (≥ 1024) | 264 px, fondo paper; arriba: selector de organización; lista de eventos recientes con miniatura; abajo: Organización, Perfil, Cerrar sesión |
| `EventNav` | Pestañas del evento: Resumen · Invitados · Confirmaciones · Invitación (abre el editor) · Administrar (owner). Escritorio: barra horizontal bajo `EventCover`. Móvil: barra inferior fija con 5 iconos + etiqueta |
| `TopBar` (móvil) | Título de la vista, botón atrás, menú de cuenta |
| `Breadcrumb` | Solo escritorio, rutas de 3+ niveles |
| `OrgSwitcher` | Menú con organizaciones del usuario y rol |

## 9. Estados estándar de pantalla

Toda pantalla especifica (ver `screen-specifications.md`):

| Estado | Patrón |
|---|---|
| Carga inicial | `Skeleton` con la forma final (sin spinners de página completa) |
| Carga de acción | Botón en `loading`; el resto de la UI sigue usable salvo el formulario afectado |
| Vacío | `EmptyState` con acción primaria |
| Error recuperable | `InlineAlert` con "Reintentar" |
| Error de validación | Errores por campo + resumen arriba del formulario con enlaces a cada campo (si > 2 errores) |
| Error no esperado | `error.tsx` del segmento: ilustración, "Algo salió mal", Reintentar / Volver |
| Sin permiso | Mismo aspecto que "no encontrado" (no revelar existencia) |
| Éxito | `Toast` (acciones rápidas) o pantalla de celebración (publicar, primera invitación enviada) |

## 10. Fundamentos de la invitación (tokens de tema)

Cada plantilla declara estos tokens; el organizador los modifica dentro de límites (paleta preset o acento propio validado):

| Token | Descripción |
|---|---|
| `--inv-bg` | Fondo de página |
| `--inv-surface` | Fondo de tarjetas/bloques |
| `--inv-surface-alt` | Fondo alterno de secciones (ritmo visual) |
| `--inv-text` | Texto principal (≥ 7:1 sobre `bg` recomendado; mínimo 4.5:1) |
| `--inv-text-muted` | Texto secundario (≥ 4.5:1) |
| `--inv-accent` | Botones y detalles (≥ 4.5:1 contra `--inv-accent-contrast`) |
| `--inv-accent-contrast` | Texto sobre accent |
| `--inv-decor` | Ornamentos, filetes, iconos decorativos (sin requisito de contraste; nunca texto) |
| `--inv-line` | Divisores |
| `--inv-overlay` | Degradado sobre fotos para legibilidad de texto |
| `--inv-font-display`, `--inv-font-accent`, `--inv-font-body` | Familias del catálogo |
| `--inv-radius` | Radio base de tarjetas/botones |
| `--inv-section-space` | Espaciado vertical entre secciones |

Validación al guardar el tema (servidor): contraste `text/bg` ≥ 4.5, `text-muted/bg` ≥ 4.5, `accent/accent-contrast` ≥ 4.5. Si el acento elegido no cumple, el editor propone automáticamente la variante más oscura/clara que sí cumple.

## 11. Breakpoints y comportamiento responsive

Se usan los breakpoints por defecto de Tailwind:

| Nombre | Mín. ancho | Dispositivo objetivo | Panel | Invitación |
|---|---|---|---|---|
| base | 0 | Teléfonos (diseño de referencia: 390 px; mínimo soportado 320 px) | Una columna; `TopBar` + `EventNav` inferior; hojas inferiores | Una columna a sangre completa; contenido 100 % − 2×20 px |
| `sm` | 640 | Teléfonos grandes / horizontal | Igual que base con más aire | Igual, contenido máx. 560 px |
| `md` | 768 | Tablets | Dos columnas en listas+detalle; `EventNav` superior | Contenido máx. 600 px; galería a 3 columnas |
| `lg` | 1024 | Laptops | `AppSidebar` visible; editor dividido (inspector + vista previa) | Composición "papel sobre fondo": columna de 640 px centrada sobre fondo con textura/decoración del tema |
| `xl` | 1280 | Escritorio | Ancho máx. 1200 px; dashboard en 2 columnas (12 col grid: 8 + 4) | Igual que `lg`; portada a sangre completa con altura 100 svh |

Reglas comunes:
- Tamaño mínimo de objetivo táctil: 44×44 px; separación ≥ 8 px.
- Usar `svh`/`dvh` para alturas de pantalla completa (barras del navegador móvil).
- Respetar `env(safe-area-inset-*)` en barras fijas inferiores.
- Sin desplazamiento horizontal en ningún breakpoint (excepto carruseles de chips intencionales, con indicio visual).

## 12. Accesibilidad (WCAG 2.1 AA)

| Área | Requisito |
|---|---|
| Contraste | Texto normal ≥ 4.5:1; texto grande (≥ 24 px o 19 px bold) y componentes UI ≥ 3:1 |
| Teclado | Todo operable con teclado; orden lógico; *skip link* "Saltar al contenido"; foco visible (§3) |
| Semántica | Landmarks (`header`, `nav`, `main`, `footer`); un `h1` por página; jerarquía de encabezados sin saltos |
| Formularios | `label` asociado; errores con `aria-describedby`; foco al primer error tras enviar; no depender del placeholder |
| Imágenes | `alt` obligatorio en contenido (el editor lo solicita); decorativas con `alt=""` y `aria-hidden` |
| Reordenamiento | Botones subir/bajar accesibles (no solo arrastrar) con anuncio `aria-live` ("Galería movida a la posición 3") |
| Dinámico | Toasts `role="status"`; errores críticos `role="alert"`; cuenta regresiva **no** anuncia cada segundo (`aria-live="off"`, texto accesible con la fecha completa) |
| Movimiento | `prefers-reduced-motion` respetado; ninguna animación > 5 s ni parpadeo |
| Idioma | `lang="es-MX"`; fechas con `Intl` en español |
| Zoom | Usable al 200 % sin pérdida de contenido; texto en `rem` |
| Fuentes script | Solo para nombres/títulos ≥ 32 px y siempre con equivalente legible en el DOM (p. ej. el nombre también aparece en texto normal o en `aria-label`) |
