# Flujos de usuario (UX)

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Complementa `docs/product/user-journeys.md` con el detalle de interacción. Pantallas `P-xx`/`I-xx` en `screen-specifications.md`.

## A. Panel

### UF-A1 · Primer uso: de la cuenta a la invitación publicada

```mermaid
flowchart TD
  A[P-02 Crear cuenta] --> B[P-03 Verifica tu correo]
  B -->|enlace del correo| C[P-05 Mis eventos · vacío]
  C -->|Crear mi primer evento| D[P-06 Paso 1: tipo]
  D --> E[P-06 Paso 2: datos]
  E --> F[P-06 Paso 3: plantilla]
  F --> G[P-08 Resumen · checklist]
  G -->|Diseñar invitación| H[P-09 Editor]
  H -->|Vista previa| I[P-21 Vista previa]
  G -->|Agregar invitados| J[P-11 / P-13]
  G -->|Publicar| K{¿Habilitado y completo?}
  K -->|Falta algo| L[Diálogo de publicación: checklist con enlaces]
  K -->|No habilitado| M[Diálogo: Contáctanos para activar]
  K -->|Sí| N[Celebración: ¡Tu invitación está publicada!]
  N --> O[Compartir: copiar enlace / WhatsApp / QR]
```

| Paso | Pantalla | Acción | Respuesta del sistema | Errores / alternos |
|---|---|---|---|---|
| 1 | P-02 | Nombre, correo, contraseña, acepta términos | Envía correo; va a P-03 | Correo inválido; contraseña corta; mensaje genérico si ya existe |
| 2 | P-03 | Abre el correo | Pantalla con "Reenviar" (habilitado tras 60 s) | Enlace expirado → `/auth/confirm` redirige a P-03 con aviso |
| 3 | P-05 | "Crear mi primer evento" | Abre asistente | — |
| 4 | P-06 | Tipo → Datos → Plantilla | Crea el evento en borrador al terminar el paso 2; paso 3 asigna plantilla | Slug ocupado → sugerencias; cerrar a mitad del paso 3 → el evento queda en borrador sin plantilla |
| 5 | P-08 | Sigue "Próximos pasos" | Checklist: Plantilla ✓ · Portada · Ubicación · Fecha límite · Invitados · Publicar | — |
| 6 | Publicar | Pulsa "Publicar" | Verifica requisitos (RN-11) y habilitación | Ver diálogos L y M |
| 7 | Celebración | — | Diálogo con destello champagne, enlace general y acciones de compartir | — |

### UF-A2 · Diseñar la invitación (editor)

| Paso | Acción | Respuesta |
|---|---|---|
| 1 | Abre **Invitación** | Escritorio: inspector (izq. 420 px) + vista previa en `PhoneFrame` (der.). Móvil: pestañas "Editar · Vista previa" |
| 2 | Pestaña **Diseño**: elige paleta (tarjetas de muestra), combinación tipográfica, ornamentos | Vista previa se actualiza al instante (estado local); botón "Guardar cambios" se activa |
| 3 | Pestaña **Secciones**: lista ordenada con switch de visibilidad y subir/bajar | Cambios de orden/visibilidad se guardan inmediatamente (acción optimista con "Deshacer" en toast) |
| 4 | Toca una sección → **inspector de sección** | Formulario específico (ver P-09 §inspectores); campos obligatorios marcados; indicador "Incompleta" si faltan datos |
| 5 | Guarda | Toast "Cambios guardados"; si el evento está publicado: "Tus invitados ya ven los cambios" |
| Alt | Conflicto de versión (otro miembro guardó antes) | `InlineAlert`: "Alguien más actualizó esta invitación. Recarga para ver la última versión" con botones Recargar / Copiar mis cambios |
| Alt | Salir con cambios sin guardar | Diálogo "¿Descartar cambios?" |

### UF-A3 · Fotografías

1. Desde **Invitación → Fotografías** o desde el inspector de Portada/Galería → "Subir fotos".
2. Selección múltiple → cada archivo muestra miniatura, barra de progreso ("Optimizando…" → "Subiendo…" → ✓).
3. Errores por archivo: "Formato no compatible", "La foto supera 20 MB" / "La foto optimizada sigue superando 2 MB", "Llegaste al límite de 60 MB" (con medidor de cuota visible: "18,4 MB de 60 MB").
4. Asignar: en Portada "Elegir foto" abre la biblioteca en modo selección; en Galería, casillas de selección + orden con subir/bajar.
5. Texto alternativo: campo por foto con ayuda "Describe la foto para personas que usan lector de pantalla".
6. Eliminar: confirmación indicando "Se usa en: Portada" cuando aplica.

### UF-A4 · Agregar invitados

**Manual**
1. **Invitados** → "Agregar grupo" → hoja lateral/inferior.
2. Campos: Nombre del grupo · Pases (stepper) · Invitados (lista dinámica "Agregar invitado", contador "2 de 4 pases con nombre") · Teléfono · Etiqueta (chips con etiquetas existentes + crear) · Notas internas.
3. "Guardar" → toast "Grupo creado" + acciones rápidas en el toast: "Enviar por WhatsApp".
4. "Guardar y agregar otro" mantiene la hoja abierta con etiqueta y pases recordados.

**Importación CSV (D-03)**
```mermaid
flowchart LR
  A[Descargar plantilla] --> B[Subir archivo]
  B --> C{Validación}
  C -->|Errores| D[Lista de errores por fila · Corregir y subir de nuevo]
  C -->|Sin errores| E[Vista previa: 85 grupos, 212 invitados, advertencias]
  E -->|Importar| F[Resumen + ir a la lista filtrada 'Importados hoy']
```

### UF-A5 · Compartir invitaciones

| Canal | Interacción |
|---|---|
| WhatsApp por grupo | Botón verde-neutro con icono de WhatsApp en cada grupo → abre WhatsApp con el mensaje → al volver, el grupo muestra "Enviado ✓" y el filtro "Por enviar" se reduce. Modo **envío en serie**: botón "Enviar a los que faltan" abre una barra con el siguiente grupo ("3 de 42 · Familia Pérez · [Enviar por WhatsApp] [Saltar]") |
| Copiar enlace | `IconButton` copiar → toast "Enlace copiado" |
| QR | Abre diálogo con QR grande, nombre del grupo debajo, "Descargar PNG" |
| Enlace general | En Resumen y Ajustes: copiar, QR, WhatsApp sin destinatario |
| Mensaje | Editor, Ajustes → Enlace y WhatsApp: editor del texto con chips insertables `{grupo}` `{pases}` `{enlace}` `{evento}` `{fecha_limite}` y vista previa tipo burbuja de chat |

### UF-A6 · Seguimiento de confirmaciones

1. **Resumen**: el anillo muestra confirmadas/no asisten/pendientes; cada cifra enlaza a la lista filtrada.
2. **Confirmaciones → Respuestas**: actividad en orden cronológico inverso; cada tarjeta: grupo, "confirmó 3 de 4", mensaje (cita), hora. Filtro: Con mensaje · Con restricciones alimentarias.
3. Confirmación manual (llamada telefónica): en el detalle del grupo (P-12) → "Registrar respuesta" → mismo formulario que ve el invitado, con nota "Se registrará como respuesta del organizador".
4. **Por revisar** (si la confirmación abierta está activa): tarjetas con nombre, asistentes, teléfono, mensaje → "Aprobar como grupo nuevo" · "Agregar a un grupo existente" (buscador) · "Rechazar".

### UF-A7 · Invitar a un coadministrador
Organización → Miembros → "Invitar" → correo + rol (RadioCards con descripción de permisos) → "Enviar invitación" → fila "Pendiente · vence en 7 días" con acciones Copiar enlace / Reenviar / Cancelar.

### UF-A8 · Ajustes y ciclo de vida
- Cambiar la fecha límite: `DateTimeInput`; si la nueva fecha ya pasó, `ConfirmDialog` "La confirmación se cerrará de inmediato".
- Pausar: `ConfirmDialog` "Tus invitados verán 'Invitación no disponible por el momento'" → Banner de evento pausado con "Reanudar".
- Archivar (owner): `ConfirmDialog` con consecuencias.
- Eliminar (owner): zona de riesgo; escribir el nombre del evento para habilitar el botón.

### UF-A9 · Operador
`/operator` → buscador (correo del owner o slug) → resultados con estado y habilitación → "Habilitar" abre hoja: interruptor, vigencia opcional, referencia del pago → Guardar.

## B. Invitación pública

### UF-P1 · Abrir la invitación personalizada

| Paso | Lo que ve el invitado | Notas |
|---|---|---|
| 1 | Vista previa del enlace en WhatsApp: título del evento (de la portada) e imagen de portada | Nunca el nombre del grupo |
| 2 | Portada a pantalla completa con nombres y fecha | LCP ≤ 2,5 s |
| 3 | Desplaza: tarjeta de saludo "Querida Familia Hernández López · 4 pases" + "Confirmar asistencia" | |
| 4 | Recorre secciones; navegación flotante aparece tras la portada | |
| 5 | Llega a Confirmación (o salta desde la navegación flotante) | |

### UF-P2 · Confirmar como representante de grupo

```mermaid
flowchart TD
  A[Formulario de confirmación] --> B{¿Grupo de 1 pase y 1 invitado?}
  B -->|Sí| C[¿Asistirás? Sí / No]
  B -->|No| D[Por cada invitado: Asistirá / No asistirá]
  D --> E{¿Hay pases libres y algún invitado asiste?}
  E -->|Sí| F[Agregar acompañante · nombre]
  E -->|No| G
  F --> G[Opcional: restricciones alimentarias / mensaje]
  C --> G
  G --> H[Enviar confirmación]
  H -->|OK| I[I-05 Gracias · resumen · Modificar respuesta]
  H -->|Fecha vencida| J[I-06 Periodo cerrado]
  H -->|Error de red| K[Mensaje + Reintentar · datos conservados]
```

Detalle de interacción:
1. Encabezado: "Confirma tu asistencia antes del **15 de mayo de 2027**" + contador de pases "Pases: 0 de 4 confirmados" que se actualiza en vivo.
2. Por invitado: dos `RadioCard` grandes ("Asistirá" / "No asistirá") en fila; obligatorio responder por todos.
3. Acceso rápido: enlace "Nadie de nuestro grupo podrá asistir" → diálogo de confirmación → marca todos como "No asistirá" y desplaza al botón de envío.
4. Acompañantes: botón "Agregar acompañante (quedan 2 pases)" → campo nombre + quitar. Deshabilitado si no quedan pases, con texto "Has usado todos tus pases".
5. Campos opcionales (si el evento los activa): restricciones alimentarias por persona que asiste (campo colapsable "¿Alguna alergia o dieta especial?") y mensaje para los anfitriones.
6. Botón "Enviar confirmación" (ancho completo); en envío: "Enviando…".
7. Éxito (I-05): ilustración del tema, "¡Gracias, Familia Hernández López!", resumen "Asistirán 3 de 4: Roberto, Lucía, Diego", botón "Agregar a mi calendario" (si UX-04) y "Modificar respuesta".
8. Validación: si falta responder por alguien, se desplaza al primero sin respuesta y se marca "Elige una opción".

### UF-P3 · Modificar la respuesta
Al volver al enlace con respuesta previa: la sección muestra el **resumen** (no el formulario) con "Modificar respuesta" → formulario precargado → enviar → nuevo resumen. Tras la fecha límite: resumen + "El periodo de confirmación terminó el 15 de mayo. Si necesitas un cambio, contacta a los anfitriones."

### UF-P4 · Confirmación abierta (enlace general)
- Desactivada: la sección de confirmación muestra "¿Recibiste una invitación personal? Usa el enlace que te enviaron para confirmar."
- Activada: formulario: Nombre completo · ¿Asistirás? · Número de personas (stepper 1–máx.) · Teléfono (opcional) · Mensaje (opcional, si está activo) · Enviar → "¡Gracias! Los anfitriones revisarán tu respuesta."
- Abuso (rate limit): "Recibimos muchas solicitudes. Intenta de nuevo en unos minutos."

### UF-P5 · Enlace no válido / evento no disponible
- I-03: tema neutro del producto (no del evento), "Este enlace no es válido" + "Si crees que es un error, contacta a quien te envió la invitación". Sin datos del evento.
- I-04 (enlace general de evento pausado): "Esta invitación no está disponible por el momento".
