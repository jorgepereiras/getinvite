# Políticas de seguridad operativa

> Iteraciones C-5 y C-6 (2026-12-18). Complementa `docs/architecture/security-model.md` (diseño) y `docs/database/rls-policies.md` (SQL).
> Cada control indica su estado **comprobado**, no el deseado. Incidentes: `incident-response.md`. Publicación: `docs/deployment/production.md`.

## 1. Pendientes antes de tener clientes reales

| # | Hallazgo | Riesgo | Qué hacer | Tipo |
|---|---|---|---|---|
| 1 | **Registro abierto en Supabase Auth.** La app lo cierra (`PUBLIC_SIGNUP_ENABLED = false`), pero el proyecto responde `disable_signup: false` | Con la clave pública, cualquiera puede crear una cuenta llamando a la API de Auth. Obtiene una organización vacía; no puede crear eventos ni ver datos ajenos (RLS), pero consume cuota y correos | Panel → Authentication → Sign In / Providers → desactivar "Allow new users to sign up" | Panel |
| 2 | ✅ **Content-Security-Policy activa** (C-6) | Limitación aceptada: admite scripts en línea, porque el prerenderizado parcial impide usar nonces. Bloquea código y conexiones de otros dominios | Detalle: `security-model.md` §9 | Resuelto |
| 3 | **Sin `Strict-Transport-Security`** en la app | La primera visita por HTTP podría interceptarse | Agregarla cuando el dominio definitivo funcione con HTTPS; empezar con un `max-age` corto | Código |
| 4 | **IP del cliente tomada del primer valor de `X-Forwarded-For`** (`src/lib/http/client-ip.ts`) | Si el proxy del hosting *agrega* al encabezado en vez de reemplazarlo, se puede falsificar y evadir los límites por IP | Verificarlo en Hostinger (`production.md` §6) y ajustar el código si hace falta | Verificación |
| 5 | **No hay aviso de privacidad ni términos** publicados | Se tratan datos personales de invitados y datos bancarios; el soporte puede verlos | Redacción con asesoría legal y página pública | Legal + código |
| 6 | ✅ **Eliminación y purga de eventos** (C-6) | La purga se ejecuta a mano: si nadie la corre, los datos permanecen | Correrla cada mes (§5) y programarla cuando exista el hosting | Resuelto; falta programarla |
| 7 | **Desarrollo y producción comparten proyecto** (ADR-034) | Las pruebas y los scripts locales actúan sobre los datos de clientes | Antes del primer cliente real, seguir `production.md` §2 | Configuración |

## 2. Contraseñas y acceso

| Control | Estado |
|---|---|
| Mínimo 8 caracteres con letras y números | En la app y en `supabase/config.toml`. En el panel se configura aparte: verificarlo en cada proyecto |
| Protección de contraseñas filtradas | Opción del panel de Auth. Activarla si el plan contratado la incluye |
| Correo confirmado | ✅ Activo (`mailer_autoconfirm: false`) |
| Contraseña temporal de clientes | ✅ ~85 bits, se muestra una vez, no se guarda, cambio obligatorio al entrar |
| Superadmin con MFA (TOTP) | ✅ Exigido en la base (`aal2`) |

Reglas para el superadministrador:
- Mínimo dos personas con el rol, para no perder el acceso si una pierde su teléfono. Máximo las imprescindibles.
- Una cuenta por persona; nunca compartida.
- `npm run admin:grant -- correo --revoke` el mismo día en que alguien deja el equipo.
- MFA también en las cuentas de Supabase, Hostinger, GitHub, dominio y correo: quien controla una de ellas controla la plataforma.
- Entregar las credenciales temporales solo al cliente, por un canal que ya usen.

## 3. Claves y rotación

| Secreto | Dónde vive | Cuándo rotar | Efecto |
|---|---|---|---|
| `SUPABASE_SECRET_KEY` | Hosting y `.env.local` | Si se filtra, al salir alguien con acceso, y cada año | **Salta RLS.** Mientras no se actualice el hosting fallan las invitaciones y el alta de clientes |
| `IP_HASH_SECRET` | Hosting y `.env.local` | Si se filtra | Reinicia los contadores de límites; no se pierden datos |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Hosting (al **compilar**) | Si se filtra | Requiere recompilar; las páginas abiertas deben recargarse |
| Contraseña de la base | Gestor de contraseñas | Si se filtra o al salir alguien | Afecta al CLI y a los respaldos, no a la app |
| Token del CLI de Supabase | Equipo del desarrollador | Si se pierde el equipo | Se revoca desde la cuenta de Supabase |
| Clave SMTP | Panel de Supabase | Si se filtra | Sin correos hasta actualizarla |

La clave *publishable* y la URL del proyecto son públicas por diseño.

**Rotar `SUPABASE_SECRET_KEY` sin interrupción:** crear una segunda clave en el panel → actualizar el hosting y volver a desplegar → probar `/e/{slug}` y una confirmación → eliminar la clave anterior. Si hubo filtración, eliminar la anterior de inmediato y aceptar la interrupción.

Reglas: secretos distintos por entorno; nunca en Git, chats, capturas ni variables `NEXT_PUBLIC_*`. Comprobado el 2026-12-18: en el historial de Git solo existe `.env.example` y no se encontraron claves secretas.

## 4. Datos personales

| Dato | Quién lo ve |
|---|---|
| Nombre, teléfono, dieta, mensajes y notas de invitados | Miembros de la organización y superadmin (auditado) |
| Nombres y respuestas del propio grupo | Quien tenga el enlace personal |
| Cuentas bancarias | Miembros, superadmin (auditado) y **quien tenga un enlace personal** |
| Fotos de la invitación | Cualquiera con la URL (bucket público, rutas no adivinables) |
| IP de visitantes | Nadie: solo se guarda un HMAC |

- Un enlace personal **es una credencial**. Si se reenvía por error, regenerarlo desde la ficha del grupo invalida el anterior.
- El CSV exportado sale del control de la plataforma: la persona que lo descarga es responsable de él.
- Las restricciones alimentarias pueden revelar datos de salud o religión: consultarlo en la revisión legal.
- Los logs no incluyen tokens, nombres, teléfonos ni formularios. No agregarlos al depurar.
- Soporte entra en modo soporte solo a petición del cliente o por un incidente. Cada acceso queda en `/admin/audit`.

## 5. Retención y eliminación

| Dato | Regla | Estado |
|---|---|---|
| Evento, invitados y respuestas | El owner lo elimina desde Administrar → Zona de riesgo; borrado definitivo 30 días después (S-09) | ✅ Eliminación en la app · purga manual mensual |
| Evento ya celebrado | Aviso y eliminación **12 meses** después (decisión del 2026-12-18) | Manual: el script los lista |
| Fotos huérfanas | Más de 24 h sin uso | Manual: `docs/deployment/storage-maintenance.md` |
| Contadores de límites | 1 día | ⚠️ Manual: `select public.purge_rate_limit_buckets();` |
| Bitácora | Sin plazo definido | **Decisión pendiente** |
| Respaldos | 30 días (decisión del 2026-12-18) | Manual |

**Purga mensual** (irreversible; `--apply` requiere autorización):

```bash
npm run events:purge              # simulación: lista lo que borraría y los eventos con más de 12 meses
npm run events:purge -- --apply   # borra fotos y datos de los eliminados hace más de 30 días
```

**Eventos con más de 12 meses:** el script solo los informa. Avisar al owner, darle 30 días para exportar su lista y después eliminar el evento en modo soporte (queda en la bitácora). El plazo debe figurar en el aviso de privacidad.

Un evento eliminado **no se puede recuperar desde la app**, y su enlace queda reservado hasta la purga.

### Eliminación inmediata a petición del owner

Solo si no puede esperar los 30 días.

Irreversible. Requiere la petición por escrito del owner, un respaldo reciente y autorización expresa.

1. Confirmar el evento (proyecto, organización y enlace):
   ```sql
   select e.id, e.name, e.slug, e.status, o.name as organizacion
   from public.events e join public.organizations o on o.id = e.organization_id
   where e.slug = '<slug>';
   ```
2. Eliminarlo por **id**. Las tablas hijas se borran en cascada:
   ```sql
   delete from public.events where id = '<id>' returning id, slug;
   ```
   Debe devolver exactamente una fila.
3. Pasadas 24 h, `npm run storage:orphans` (simulación), revisar la lista y repetir con `-- --apply`. Nunca borrar `storage.objects` con SQL: no elimina el archivo.
4. Los datos siguen en los respaldos hasta que estos caduquen: informarlo al cliente.

## 6. Revisión periódica

| Frecuencia | Tarea |
|---|---|
| Semanal | Errores en los logs del hosting; `/admin/audit` sin accesos inesperados |
| Mensual | Uso del plan, purga de eventos, huérfanos, purga de contadores, `npm audit --omit=dev` |
| Con cada migración | `npx supabase db advisors --remote --type security`, pruebas de integración en desarrollo |
| Trimestral | Superadmins y accesos a proveedores; **ensayo de restauración** |

**Asesores (2026-12-18):** avisos `authenticated_security_definer_function_executable` en RPC como `admin_*`. Son intencionales: cada función verifica el rol dentro de la base. Una función nueva en esa lista debe revisarse igual. `npm audit --omit=dev`: 0 vulnerabilidades.
