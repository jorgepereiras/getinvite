# Guía de despliegue a producción

> Iteración C-5 (2026-12-18). Hosting gestionado de Node.js en Hostinger (ADR-025) + Supabase.
> **Nada de esto se ha ejecutado. Cada despliegue y cada migración a producción requieren autorización expresa.**
> Lo marcado con 🔎 no pudo comprobarse sin una cuenta de hosting.

## 1. Decisiones previas

| Decisión | Recomendación |
|---|---|
| Proyecto de Supabase | **Uno nuevo para producción.** "Invitaciones Project" (`qbliozjiavyhysosqetx`) es el de desarrollo: las pruebas crean y borran usuarios en él. El CLI lo muestra como "production", pero se usa para desarrollo |
| Plan de Supabase | **Pro** al tener clientes: Free se pausa tras 7 días de poca actividad y no incluye respaldos automáticos |
| Dominio | Definirlo antes de enviar invitaciones: los enlaces y QR ya enviados lo llevan escrito |
| Correo | SMTP propio (AP-02): recuperar la contraseña depende de él |

Resolver además los pendientes de `docs/security/policies.md` §1.

## 2. Supabase de producción

1. Crear el proyecto (PostgreSQL 17, región cercana a México). Guardar la contraseña en el gestor.
2. Aplicar el esquema **indicando el ref**, sin cambiar el proyecto enlazado:
   ```bash
   npx supabase db push --remote=<ref-prod> --dry-run   # revisar: 20 migraciones la primera vez
   npx supabase db push --remote=<ref-prod>             # con autorización
   npx supabase db advisors --remote=<ref-prod> --type security
   ```
3. Configurar Auth **en el panel**:

   | Ajuste | Valor |
   |---|---|
   | Site URL | `https://<dominio>` |
   | Redirect URLs | `https://<dominio>/auth/confirm` |
   | Allow new users to sign up | **Desactivado** |
   | Confirmación de correo | Activada |
   | Contraseña | Mínimo 8, letras y números |
   | MFA → TOTP | **Activado** (sin él nadie puede entrar a `/admin`) |
   | SMTP | Proveedor propio con dominio verificado (SPF y DKIM) |
   | Plantillas de correo | Enlaces con `token_hash` (`docs/architecture/accounts.md` §7) |

> ⚠️ **No ejecutar `supabase config push`.** `supabase/config.toml` es para uso local: subiría `localhost` como URL del sitio, abriría el registro y desactivaría TOTP, dejando a los superadmins sin acceso.

## 3. Variables de entorno

| Variable | Valor en producción |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://<dominio>`. Si falta, la app usa `http://localhost:3000` **sin avisar** y los QR salen mal |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de producción |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` de producción |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` de producción |
| `IP_HASH_SECRET` | Nuevo, 32 caracteres o más |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Nuevo, 32 bytes en base64 |

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # una vez por secreto
```

- **Deben existir antes de compilar:** las `NEXT_PUBLIC_*` y la clave de Server Actions quedan incluidas en el build. Cambiarlas exige recompilar.
- `EMAIL_API_KEY` y `EMAIL_FROM` están en `.env.example`, pero el código aún no las usa.
- **No definir `INTEGRATION_ALLOWED_PROJECT_REF`** en producción: es el seguro que impide ejecutar las pruebas contra ese proyecto.

## 4. Hostinger

Según su documentación (consultada el 2026-12-18): admite Next.js, Node 18/20/22/24, despliegue desde GitHub/GitLab o archivo, variables de entorno, logs de compilación y de ejecución.

| Ajuste | Valor |
|---|---|
| Framework | Next.js |
| Node | **24** (la versión de desarrollo; mínimo 20.9) |
| Gestor de paquetes | npm |
| Compilación | `npm run build` |
| Arranque | `npm run start` 🔎 |
| Variables | Las del §3, antes del primer despliegue |

- **Despliegue automático:** al conectar Git, cada push a la rama elegida publica. Como aquí se trabaja directamente en `main`, usar una rama `production` aparte evita publicar sin querer.
- **Vistas previas de pull requests:** no darles las variables de producción.

## 5. Publicar

**Antes** (en desarrollo): `npm run check`, `npm run test:integration` y `npm run test:e2e` en verde. No ejecutar el build durante las E2E: comparten `.next`.

1. Respaldo de producción (`backups.md`), salvo en el primer despliegue.
2. Migraciones, siempre **antes** que el código y compatibles con la versión publicada.
3. Desplegar y revisar el log de compilación.
4. Primer superadmin: crear su usuario en el panel de Supabase (Authentication → Users, correo confirmado) y asignar el rol. El script lee `.env.local`, que apunta a desarrollo, así que se usa un archivo aparte (ignorado por Git), que se borra al terminar:
   ```bash
   node --env-file=.env.production.local scripts/admin-grant.mjs correo@dominio
   ```
   Comprobar que el mensaje muestra el ref de **producción**. Luego activar la verificación en dos pasos en `/admin/mfa`.

   > `next build` y `next start` también leen `.env.production.local`: no compilar en ese equipo mientras el archivo exista.

## 6. Verificar

```bash
D=https://<dominio>
curl -sI $D/login                 # 200 con X-Frame-Options, Referrer-Policy y X-Content-Type-Options
curl -sI $D/app                   # 307 a /login?next=%2Fapp
curl -sI $D/dev/supabase          # 404
curl -sI $D/i/abcdefghijklmnopqrstuvwx | grep -i referrer   # no-referrer
curl -sI http://<dominio>         # redirige a https
```

Los primeros cuatro se comprobaron en local con `next start` el 2026-12-18. Una invitación inexistente muestra "No encontramos esta página" con **estado 200**, porque la página se envía por partes: no usar el código HTTP para vigilarla.

A mano, con un cliente de prueba:
- [ ] Alta desde `/admin`, entrada con contraseña temporal y cambio obligatorio
- [ ] Recuperar contraseña: llega el correo y el enlace abre el dominio correcto
- [ ] Subir foto, publicar y abrir `/e/{slug}` en un teléfono
- [ ] Vista previa del enlace en WhatsApp con imagen
- [ ] QR y enlace personal con el dominio definitivo
- [ ] Confirmar asistencia y verla en Confirmaciones
- [ ] Descargar el archivo de calendario

Comprobaciones del hosting (ADR-025):
- [ ] 🔎 Las acciones funcionan: si fallan todas con un error de origen, el proxy no reenvía bien `Host`/`X-Forwarded-Host`
- [ ] 🔎 **IP del cliente:** enviar `X-Forwarded-For: 1.2.3.4` y ver qué recibe la app. Si conserva el valor inventado en primer lugar, corregir `client-ip.ts` antes de lanzar
- [ ] 🔎 Número de procesos y memoria disponible
- [ ] Logs de ejecución accesibles

## 7. Volver atrás

- **Código:** Hostinger conserva compilaciones anteriores y permite regresar a una.
- **Base de datos:** no hay migraciones inversas. Se corrige con una migración nueva; por eso deben ser compatibles con la versión anterior. Restaurar un respaldo pierde las confirmaciones posteriores: último recurso.

## 8. Operación

- Vigilar `/login` y una invitación de prueba (buscando su título) con un monitor externo. Las visitas no garantizan evitar la pausa del plan Free.
- Límites y limpieza: `storage-maintenance.md`. Incidentes: `docs/security/incident-response.md`.

## Fuentes

[Node.js en Hostinger](https://docs.hostinger.com/node.js/overview) · [Crear una app](https://docs.hostinger.com/node.js/creating-an-app) · [Supabase: paso a producción](https://supabase.com/docs/guides/deployment/going-into-prod) · [Precios de Supabase](https://supabase.com/pricing) · [Next.js: self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
