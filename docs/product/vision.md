# Visión del producto

> Estado: **Aprobado v1.0 — 2026-11-03**
> Última actualización: 2026-11-03

## 1. Problema

Las familias que organizan una boda o unos XV años necesitan invitar a decenas o cientos de personas, saber quién asistirá y cuántos lugares ocupará cada familia. Hoy lo hacen con invitaciones impresas, imágenes estáticas enviadas por WhatsApp y hojas de cálculo armadas a mano. El resultado:

- Las confirmaciones llegan dispersas (mensajes, llamadas, notas de voz).
- No se controlan los "pases" por familia y aparecen acompañantes no previstos.
- No hay una fecha límite clara ni recordatorios.
- La información del evento (ubicación, horarios, vestimenta, regalos) se repite una y otra vez por chat.

## 2. Propuesta de valor

Una plataforma web donde el organizador:

1. Crea su evento a partir de una plantilla elegante y la personaliza sin conocimientos técnicos.
2. Registra a sus invitados agrupados por familia, con un número de pases por grupo.
3. Envía a cada familia un enlace personalizado (por WhatsApp o en un QR impreso).
4. Recibe confirmaciones estructuradas, por persona y por grupo, hasta una fecha límite.
5. Consulta en tiempo real cuántas personas asistirán.

Para el invitado: una invitación bonita, rápida en el celular, que muestra todo lo necesario y le permite confirmar en menos de un minuto, sin crear una cuenta.

## 3. Modelo comercial (MVP)

- La plataforma **no procesa pagos**. El cliente paga directamente al equipo del producto, fuera del sistema.
- La plataforma debe permitir que el equipo del producto (operador de plataforma) controle qué eventos pueden publicarse. El registro y la edición en borrador son libres; **publicar** requiere que un operador habilite el evento tras recibir el pago (D-01 en [`mvp-scope.md`](./mvp-scope.md)).

## 4. Público objetivo inicial

- Parejas que organizan su boda.
- Familias que organizan los XV años de una hija.
- Mercado inicial supuesto: México / Latinoamérica hispanohablante (ver supuesto **S-01**).

Los planners y agencias no son el objetivo del MVP, pero el modelo multiorganización y multievento no debe impedir atenderlos más adelante.

## 5. Principios de producto

1. **Móvil primero.** La mayoría de los invitados abrirá la invitación desde WhatsApp en un celular.
2. **Cero fricción para el invitado.** Sin cuentas ni contraseñas. El enlace personalizado ya identifica al grupo.
3. **Personalización guiada, no libre.** El organizador elige plantilla, colores, tipografías y contenido de secciones predefinidas. No hay un lienzo libre.
4. **Privacidad por defecto.** Nadie ve la lista de invitados salvo los administradores del evento. Un invitado solo ve los datos de su propio grupo.
5. **Datos confiables.** Cada confirmación queda asociada a un invitado o a un pase, con fecha y hora.

## 6. Métricas de éxito del MVP

| Métrica | Objetivo inicial |
|---|---|
| Tiempo para publicar una invitación desde el registro | ≤ 30 min |
| Tasa de respuesta de grupos antes de la fecha límite | ≥ 70 % |
| Tiempo de confirmación de un invitado | ≤ 60 s |
| Carga de la invitación pública en 4G (LCP) | ≤ 2,5 s |
| Eventos publicados por clientes que pagaron | Seguimiento manual |

## 7. Documentos relacionados

- [Personas](./personas.md)
- [Requerimientos funcionales](./functional-requirements.md)
- [Reglas de negocio](./business-rules.md)
- [Alcance del MVP](./mvp-scope.md)
- [Recorridos de usuario](./user-journeys.md)
