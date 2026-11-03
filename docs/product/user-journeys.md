# Recorridos de usuario

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Recorridos de punta a punta. Las referencias `F-XX` apuntan a [`functional-requirements.md`](./functional-requirements.md).

## UJ-01 · Mariana publica su invitación de boda (Owner)

| # | Paso | Pantalla / acción | Ref. |
|---|---|---|---|
| 1 | Llega desde la página de ventas y se registra | Crear cuenta → verificar correo | F-01 |
| 2 | Ve el estado vacío "Crea tu primer evento" | Panel | F-04 |
| 3 | Elige **Boda**, captura "Boda Mariana y Luis", 14/06/2027 18:00, America/Mexico_City | Nuevo evento | F-04 |
| 4 | Revisa 2 plantillas de boda y elige "Clásica" | Galería de plantillas | F-05 |
| 5 | Cambia la paleta a verde salvia, sube la foto de portada y completa los anfitriones, la historia, los horarios (ceremonia y recepción), 2 ubicaciones, la vestimenta y los regalos | Editor + vista previa | F-06, F-07, F-08 |
| 6 | Oculta la sección "Historia" porque no la quiere | Editor | F-06 |
| 7 | Define la fecha límite: 15/05/2027 23:59 | Configuración | F-12 |
| 8 | Abre la vista previa completa en su celular | Vista previa privada | F-06 |
| 9 | Pulsa "Publicar" → lista de verificación OK → "Tu evento aún no está habilitado; contáctanos" | Publicar | F-03, F-04 |
| 10 | Paga al equipo; el operador habilita el evento | Panel interno | F-03 |
| 11 | Pulsa "Publicar" de nuevo → evento `publicado` | Publicar | F-04 |

**Resultado esperado:** invitación pública en línea en ≤ 30 minutos de trabajo efectivo.

## UJ-02 · Mariana invita a Luis como editor

1. Miembros → "Invitar" → luis@… con rol **Editor** (F-02).
2. Luis recibe el correo, crea su cuenta con ese correo y acepta.
3. Luis ve el evento y puede capturar invitados, pero no ve "Eliminar evento" ni "Miembros".

## UJ-03 · Captura de invitados y envío por WhatsApp (Owner/Editor)

1. Invitados → "Nuevo grupo": "Familia Hernández López", **4 pases**, teléfono +52…, etiqueta "Novia" (F-09).
2. Agrega los nominales "Roberto Hernández" y "Lucía López" (quedan 2 pases libres).
3. Para el resto de los invitados descarga la plantilla CSV, la llena en su hoja de cálculo, la importa, revisa la vista previa y confirma (F-09, D-03).
4. Revisa la plantilla del mensaje de WhatsApp (F-15):
   > "¡Hola {grupo}! Con mucho cariño los invitamos a nuestra boda. Tienen {pases} pases. Confirmen aquí antes del {fecha_limite}: {enlace}"
5. Filtra "No enviados" y pulsa el botón de WhatsApp de cada grupo → envía en WhatsApp → vuelve a la lista; el grupo queda marcado como `enviado`.
6. Para la tía que pidió una invitación impresa, descarga el **QR** de su grupo (F-14).

## UJ-04 · Don Roberto confirma por su familia (Representante)

1. Abre el enlace desde WhatsApp en su celular (F-10).
2. Ve la portada y el saludo "Familia Hernández López · 4 pases".
3. Se desplaza por la fecha, la cuenta regresiva, los horarios, la ubicación (pulsa "Abrir en Waze") y la vestimenta.
4. En **Confirmación** (F-11):
   - Roberto Hernández → **Asistirá**.
   - Lucía López → **Asistirá**.
   - "Agregar acompañante" → "Diego Hernández".
   - El cuarto pase queda sin usar.
5. Pulsa "Enviar confirmación" → "¡Gracias! Confirmaste 3 de 4 pases."
6. Una semana después, su otro hijo sí puede ir: vuelve a abrir el enlace → "Modificar respuesta" → agrega "Ana Hernández" → envía (permitido antes de la fecha límite, D-02).

**Alterno A — No asistirán:** pulsa "Nadie de nuestro grupo podrá asistir" → confirma → todos `no_asiste`.
**Alterno B — Fuera de plazo:** abre el enlace después de la fecha límite → ve su respuesta registrada y "El periodo de confirmación terminó; contacta a los anfitriones".
**Alterno C — Enlace regenerado:** abre un enlace viejo → "Este enlace no es válido. Contacta a los anfitriones."

## UJ-05 · Andrea, invitación individual con acompañante

1. Su grupo "Andrea Ruiz" tiene 2 pases y 1 nominal.
2. Confirma "Asistiré" y agrega como acompañante a "Carlos Méndez".
3. Si intenta agregar a otra persona, el botón está deshabilitado: "Has usado todos tus pases".

## UJ-06 · Visitante con enlace genérico y RSVP abierto

1. El evento tiene el RSVP abierto activado, con un máximo de 2 asistentes por respuesta (F-13).
2. El visitante abre el enlace genérico, ve la invitación y, en Confirmación, captura su nombre, 2 asistentes, el teléfono y "Asistiré".
3. Ve "Recibimos tu respuesta; los anfitriones la revisarán".
4. Mariana ve en el dashboard "3 respuestas por revisar" → aprueba una (se crea un grupo de 2 pases confirmados), vincula otra a un grupo existente (S-15) y rechaza la tercera.

**Con el RSVP abierto desactivado:** el visitante ve la invitación y, en Confirmación, el texto "Usa el enlace personal que recibiste de los anfitriones".

## UJ-07 · Patricia organiza los XV años de Sofía desde el celular

1. Se registra y crea el evento **XV años**: "XV Sofía", 20/09/2027 19:00.
2. Elige una plantilla de XV años; las secciones sugieren "Mis padres", "Mis padrinos" y "Sobre mí".
3. Sube 12 fotos de la sesión a la galería desde el celular (F-08).
4. Horarios: "Misa de acción de gracias 18:00" (parroquia) y "Recepción 20:00" (salón), cada uno con su ubicación.
5. Vestimenta: "Formal · evitar color rosa (reservado para la quinceañera)".
6. Invita a Sofía como **viewer** para que vea las confirmaciones.

## UJ-08 · Seguimiento con el dashboard

1. Mariana abre "Resumen" (F-16): 250 pases, 140 confirmados, 20 no asisten, 60 pendientes, 70 % de respuesta, 12 grupos sin abrir.
2. Pulsa "12 sin abrir" → la lista se filtra → reenvía el WhatsApp a esos grupos.
3. Su tío le confirma por teléfono → ella marca la confirmación manualmente en la ficha del grupo (origen: `organizador`).
4. Después de la fecha límite exporta el CSV (S-13) para el banquete.

## UJ-09 · Habilitación por el operador (D-01)

1. El cliente avisa que pagó.
2. El operador entra al panel interno, busca por correo del owner o por slug y ve: organización, owner, evento, estado y habilitación.
3. Marca "Habilitado", escribe la referencia del pago y, opcionalmente, la vigencia.
4. El cliente ya puede publicar.

## UJ-10 · Cierre del evento

1. Pasa la fecha límite → el RSVP se cierra automáticamente.
2. Pasa la fecha del evento → la cuenta regresiva muestra el mensaje posterior y la invitación sigue visible.
3. Semanas después, el owner **archiva** el evento → la invitación pública deja de estar disponible y los datos quedan en solo lectura en el panel.
