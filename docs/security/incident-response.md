# Respuesta a incidentes

> Iteración C-5 (2026-12-18). Orden general: **contener → conservar evidencia → corregir → comunicar → aprender**.
> Responsable y contacto legal: **por definir antes del lanzamiento**.

## 1. Gravedad

| Nivel | Ejemplos | Respuesta |
|---|---|---|
| **Alta** | Clave secreta filtrada, cuenta de superadmin comprometida, datos de un cliente visibles para otro | Inmediata |
| **Media** | Enlace personal difundido, abuso de formularios, invitaciones caídas | Mismo día |
| **Baja** | Error sin exposición de datos | Siguiente iteración |

## 2. Contención por caso

**Clave secreta de Supabase filtrada**
1. Crear una clave nueva y eliminar la filtrada (`policies.md` §3).
2. Actualizar el hosting y desplegar. Rotar también `IP_HASH_SECRET` si estaba en el mismo lugar.
3. Revisar los logs de API y Auth en Supabase desde la fecha probable. **La clave salta RLS, y su uso directo no queda en la bitácora de la app.**
4. Si llegó a Git, borrar el commit no basta: la clave se considera comprometida.

**Cuenta de superadmin comprometida**
1. `npm run admin:grant -- correo --revoke`. No retira al último: asignar antes a otra persona.
2. Bloquear al usuario en Supabase → Authentication → Users y cerrar sus sesiones.
3. Revisar `/admin/audit`: organizaciones abiertas, exportaciones y contraseñas restablecidas.

**Cuenta de un cliente comprometida**
1. Generar una contraseña temporal desde el detalle de su organización y entregarla por otro canal.
2. Cerrar las sesiones abiertas en Supabase Auth.
3. Revisar con el cliente sus **cuentas bancarias de la mesa de regalos**: cambiarlas es el fraude más probable.

**Enlace personal difundido:** regenerar el enlace del grupo, revisar su historial de respuestas y enviar el nuevo.

**Abuso de la confirmación abierta:** desactivarla en el editor, Ajustes → Confirmaciones (efecto inmediato) y rechazar las solicitudes. Si se repite, evaluar captcha (AP-03).

**Datos visibles para quien no debe**
1. Pausar el evento afectado. Si es general, detener la aplicación en el hosting.
2. Anotar qué datos, de quién, desde cuándo y cómo se detectó.
3. Corregir con una prueba de integración que reproduzca el caso antes de reactivar.

**Supabase no disponible**
1. Revisar <https://status.supabase.com> y si el proyecto Free está **pausado** (reactivar desde el panel).
2. Tras reactivar es normal ver errores 521 y `PGRST205` durante unos minutos (observado el 2026-12-14).

## 3. Evidencia

Antes de cambiar nada, si la contención lo permite: exportar los logs de Supabase y del hosting (su retención es limitada), copiar las filas relevantes de `platform_audit_log` y anotar las horas en UTC. Guardarlo en un lugar privado, nunca en el repositorio.

## 4. Comunicación

Si hubo exposición de datos personales, avisar a los clientes afectados con hechos comprobados: qué pasó, qué datos, qué se hizo y qué deben hacer. **Los plazos y la obligación de notificar a titulares o autoridades los define el asesor legal.**

## 5. Cierre

Registrar en `docs/security/` sin datos personales: cronología, causa, impacto, corrección y medidas para evitar que se repita.
