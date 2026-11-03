# Personas y actores

> Estado: **Aprobado v1.0 — 2026-11-03**

## Actores del sistema

| Actor | Autenticado | Descripción |
|---|---|---|
| **Owner** (propietario) | Sí | Miembro de una organización con control total: eventos, miembros y eliminación. |
| **Editor** | Sí | Miembro que crea y edita eventos, invitados e invitaciones. No gestiona miembros ni elimina la organización ni eventos. |
| **Viewer** (lector) | Sí | Miembro de solo lectura: ve invitados, confirmaciones y estadísticas. |
| **Representante de grupo** | No (token) | Invitado que abre el enlace personalizado de su grupo y confirma por sí mismo y por los demás integrantes. |
| **Visitante público** | No | Persona con el enlace genérico del evento. Ve la invitación y, si el evento lo permite, envía un RSVP abierto. |
| **Operador de plataforma** | Sí | Personal del equipo del producto. Habilita eventos para su publicación tras el pago externo y da soporte (D-01). |

"Organizador" es el término genérico para cualquier miembro autenticado de una organización (owner, editor o viewer).

---

## Persona 1 — Mariana, la novia organizadora (Owner)

- **Edad:** 29 · **Ocupación:** profesionista · **Dispositivo:** celular y laptop.
- **Contexto:** se casa en 7 meses y tiene unos 250 invitados en unas 90 familias.
- **Objetivos:**
  - Tener una invitación bonita que combine con la estética de la boda.
  - Saber exactamente cuántas personas asistirán para negociar con el banquete.
  - Evitar que lleguen acompañantes no invitados.
- **Frustraciones:** perseguir confirmaciones por WhatsApp y llevar una hoja de cálculo desactualizada.
- **Necesita del producto:** control de pases por familia, una fecha límite, estadísticas claras y envío rápido por WhatsApp.

## Persona 2 — Luis, el novio coadministrador (Editor)

- Ayuda a capturar a los invitados de su lado de la familia y a enviar enlaces.
- Necesita acceso propio (no compartir la contraseña de Mariana) y no debería poder borrar el evento por error.

## Persona 3 — Patricia, la mamá de la quinceañera (Owner)

- **Edad:** 45 · **Uso tecnológico:** medio, principalmente desde el celular.
- **Contexto:** organiza los XV años de su hija Sofía, con unos 150 invitados.
- **Objetivos:** una invitación con la foto de Sofía, los padrinos, el itinerario (misa y recepción) y el código de vestimenta.
- **Frustraciones:** herramientas complejas o en inglés.
- **Necesita del producto:** flujo guiado, textos en español y edición posible desde el celular.

## Persona 4 — Sofía, la quinceañera (Viewer o Editor)

- Quiere ver quién confirmó y elegir las fotos de la galería.

## Persona 5 — Don Roberto, representante de familia (Invitado)

- **Edad:** 62 · **Uso tecnológico:** básico; usa WhatsApp a diario.
- **Contexto:** recibe por WhatsApp el enlace de "Familia Hernández López, 4 pases".
- **Objetivos:** ver fecha, hora y lugar, y confirmar quiénes de su familia irán.
- **Frustraciones:** formularios largos, letras pequeñas y que le pidan registrarse.
- **Necesita del producto:** botones grandes, su familia ya precargada y confirmar con dos o tres toques.

## Persona 6 — Andrea, invitada individual (Invitado)

- Recibe una invitación para 1 persona (o 1 + acompañante).
- Quiere confirmar y, si tiene un pase extra, registrar el nombre de su acompañante.

## Persona 7 — Visitante con enlace genérico

- Encuentra el enlace en una publicación o se lo reenvían.
- Puede ver la invitación. Solo puede confirmar si el evento tiene activado el RSVP abierto, y su respuesta queda **por revisar**.

## Persona 8 — Operador de plataforma (equipo interno)

- Recibe el pago del cliente por fuera del sistema.
- Necesita habilitar para publicación el evento del cliente y resolver incidencias de soporte.
- No debe tener acceso innecesario a datos personales de invitados (D-01: solo ve organización, owner, evento y estado).
