# Distribución de invitaciones (F-10, F-14, F-15)

> Iteración de distribución (2026-11-05). Sin migraciones: usa `guest_groups.access_token`, `sent_at` y `events.whatsapp_template` (0003/0016). Dependencia `qrcode` (ADR-013).

## 1. Los dos enlaces

| Enlace | Para qué | Quién lo ve | Dónde se obtiene |
|---|---|---|---|
| **Público** `/{dominio}/e/{slug}` | Difusión general (redes, impresos masivos) | Cualquiera con el enlace | Resumen → "Compartir invitación" (copiar, QR, WhatsApp) |
| **Personal** `/{dominio}/i/{token}` | Que cada grupo vea su saludo, sus lugares y **confirme** (F-11) | Quien tenga el enlace del grupo | Invitados → grupo → "Enlace personal" (copiar, QR, WhatsApp) y botón WhatsApp en la lista |

- **Enlace público:** muestra la invitación publicada, pero no permite confirmar.
  - Confirmar sin enlace personal sería el RSVP abierto (F-13), aún no implementado.
- **Enlace personal:** muestra además los datos bancarios de regalos (D-06).
- Ambos enlaces funcionan solo con el evento **publicado** y con suscripción vigente.
  - Antes de publicar, el panel avisa: "El enlace y el QR funcionarán cuando publiques".

## 2. Token del enlace personal

- **Generación:** en PostgreSQL con `gen_random_bytes(18)` y codificación base64url: 24 caracteres y **144 bits** de entropía (ADR-012). No se deriva del nombre ni de ningún dato del grupo y no es secuencial.
- **Permisos:** no es escribible por clientes (privilegios por columna). Solo lo cambia `regenerate_group_token`, para owner o editor.
- **Revocable:** "Regenerar enlace" (RN-43). El anterior deja de funcionar de inmediato, igual que su QR, y las respuestas del grupo se conservan. Eliminar el grupo también lo revoca.
- **Respuesta genérica:** un token inválido, revocado o de un evento no disponible muestra la misma pantalla neutra, sin revelar cuál de los casos es.
- **Límite de frecuencia:** máximo 120 visitas a `/i/` cada 10 minutos por IP (HMAC), para frenar la enumeración de tokens.
- **Privacidad de la URL:** `noindex` y `Referrer-Policy: no-referrer`, para que el token no se filtre por indexadores ni al abrir enlaces externos.

## 3. Código QR (F-14)

- **Generación:** en el servidor con `qrcode` (PNG de 1024 px, margen 4, corrección M) en Route Handlers autenticados:
  - grupo: `/app/{org}/events/{evento}/guests/{grupo}/qr`;
  - enlace público: `/app/{org}/events/{evento}/qr`.
- **Contenido:** **solo la URL vigente** (RN-63). Ni nombres, ni teléfonos, ni datos del evento. Las pruebas leen el PNG con un lector de QR y comparan el resultado con la URL exacta.
- **Respuesta HTTP:** `Cache-Control: private, no-store`, porque el QR de un grupo lleva su token.
  - `?download=1` lo entrega como archivo `qr-{nombre}.png`.
  - Miembros de otra organización o sin sesión: 404 o redirección a iniciar sesión.
- **Revocación:** al regenerar el enlace, el QR impreso anterior queda inválido (RN-64). Hay que volver a descargarlo e imprimirlo.
- **Sin servicios externos:** los tokens nunca se envían a terceros (ADR-013).

## 4. WhatsApp (F-15)

- **Mecanismo:** botón que abre `https://wa.me/{teléfono}?text={mensaje}` en una pestaña nueva.
  - Con teléfono del grupo, abre esa conversación (RN-67).
  - Sin teléfono, abre `wa.me/?text=` para elegir el contacto.
- **Sin envío automático:** el organizador pulsa "Enviar" en WhatsApp (RN-65). **No se usa la API de WhatsApp Business.**
- **Mensaje personalizable** (editor, Ajustes → "Enlace y WhatsApp", RN-66):
  - variables cerradas `{grupo}`, `{pases}`, `{enlace}` (obligatoria), `{evento}` y `{fecha_limite}`;
  - hasta 1000 caracteres;
  - validado en el servidor y en la base, con vista previa y "Restablecer predeterminado";
  - texto predeterminado por tipo de evento (boda o XV).
- **Enviado (RN-68):** al pulsar el botón, el grupo se marca como **enviado**. También se marca o desmarca a mano. El filtro "Por enviar" de la lista ayuda a ir grupo por grupo.
- **Enlace público:** se comparte con un texto genérico y sin destinatario.

### 4.1 Recordatorios y avisos de cambio (MP+3, ADR-038)

Pestaña **Mensajes** (`/app/{org}/events/{evento}/messages?tipo=invitacion|recordatorio|cambio`), para owner y editor.

| Mensaje | A quién | Se marca en | Texto |
|---|---|---|---|
| Invitación | Grupos sin marcar como enviados | `guest_groups.sent_at` | `events.whatsapp_template` |
| Recordatorio | Enviados, sin respuesta o con respuesta parcial; descansan 3 días | `guest_groups.reminded_at` | `events.reminder_template` |
| Aviso de cambio | Enviados, salvo los que no asistirán | `guest_groups.change_notified_at` | `events.change_template` + `events.change_notice` |

- Cada texto se edita por separado. `{cambio}` solo existe en el aviso y es obligatorio.
- Al abrir WhatsApp el grupo pasa a la lista de enviados; "No lo envié" lo regresa.
- "Empezar un aviso nuevo" vuelve a poner a todos por avisar; "Corregir el texto" no.

## 5. Limitaciones conocidas

| Limitación | Detalle |
|---|---|
| "Enviado" no significa entregado | Se marca al abrir WhatsApp; no hay confirmación de entrega ni de lectura. La métrica "abierto" (RN-71) indica si el grupo visitó su enlace |
| Envío uno por uno | Sin envíos masivos ni programados (fuera del MVP; requeriría WhatsApp Business API) |
| Teléfono | Debe estar en E.164; el formato y la existencia del número no se verifican contra WhatsApp. Si no tiene WhatsApp, el usuario verá el aviso de WhatsApp |
| Dispositivo | En computadora abre WhatsApp Web o la app de escritorio; el usuario debe tener sesión iniciada |
| Longitud | WhatsApp acepta mensajes largos, pero la plantilla se limita a 1000 caracteres |
| QR impresos y regeneración | Regenerar un enlace invalida los QR ya impresos de ese grupo |
| Reenvío | Un enlace personal reenviado a otra persona da acceso a ese grupo (como cualquier enlace secreto). Si se sospecha, se regenera |
| Enlace público | No identifica al invitado ni permite confirmar (hasta implementar F-13) |
| QR masivo | La descarga de todos los QR en ZIP o PDF está fuera del MVP (D-04) |
| Aperturas | Se cuentan al cargar `/i/`; previsualizadores de enlaces (WhatsApp, redes) pueden sumar visitas |

## 6. Pruebas

- **Unitarias** (`src/features/sharing/sharing.test.ts`):
  - QR **leído** con `jsqr` igual a la URL exacta;
  - QR distinto tras regenerar;
  - nombre de archivo seguro;
  - plantillas: validación, sustitución y textos predeterminados válidos;
  - `wa.me` con y sin teléfono, codificación de acentos, saltos de línea, `&` y `#`.
- **Integración** (`src/test/sharing.integration.test.ts`, Supabase real):
  - formato y unicidad del token;
  - **lectura** (QR → URL → grupo) y **revocación** (el token anterior deja de resolver y el nuevo funciona; viewer y ajenos no pueden revocar);
  - plantilla en la base ({enlace} obligatorio, ≤ 1000, viewer sin permiso);
  - marca de envío y su reflejo en el dashboard.
- **E2E** (`e2e/sharing.spec.ts`):
  - copiar al portapapeles;
  - QR servido por la app y leído en la prueba; descarga PNG con nombre;
  - WhatsApp al teléfono del grupo con el texto correcto, más la marca de enviado y desenviado;
  - editor de mensaje con variables, validación y vista previa;
  - regenerar: el enlace anterior muestra "no válido" y el QR cambia;
  - enlace público y QR con `/e/{slug}`;
  - 404 del QR de otra organización y sin sesión.
