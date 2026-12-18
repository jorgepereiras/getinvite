# Entornos, variables y despliegue

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Procedimiento operativo: `docs/deployment/production.md` (despliegue), `docs/deployment/backups.md` (respaldos) y `docs/security/policies.md` (rotación de claves). **No se despliega nada sin autorización expresa.**

## 1. Requisitos locales

| Herramienta | Versión detectada / requerida | Nota |
|---|---|---|
| Node.js | 24.22.2 en desarrollo | `engines.node` según la versión disponible en Hostinger (≥ 20.9, requisito de Next 16) |
| npm | 11.19.1 | Gestor obligatorio |
| Git | — | Control de versiones |
| Supabase CLI | vía `npx supabase` (devDependency) | Migraciones, tipos, pruebas SQL |
| Docker Desktop | no instalado | No necesario: desarrollo contra Supabase en la nube (AP-04, ADR-026) |
| Cuenta Supabase + `SUPABASE_ACCESS_TOKEN` | — | Para enlazar el CLI al proyecto `dev`; solo en el entorno del desarrollador |
| Navegadores Playwright | `npx playwright install` | Cuando se incorporen pruebas E2E |

## 2. Entornos

| Entorno | App | Base de datos | Uso |
|---|---|---|---|
| **Desarrollo** | `npm run dev` (localhost:3000) en esta máquina | "Invitaciones Project" (nube) | Desarrollo, pruebas unitarias, de integración (RLS) y E2E |
| **Producción** | Hostinger (AP-01, ADR-025) | **El mismo proyecto** (ADR-034; evaluar plan de pago al tener clientes) | Clientes reales |

No hay entorno de *staging* (ADR-026).

Compartir proyecto obliga a retirar las pruebas de él antes del primer cliente real: `docs/deployment/production.md` §2.

## 3. Variables de entorno

| Variable | Ámbito | Obligatoria | Descripción |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | público | Sí | URL base absoluta (enlaces de invitación, QR, redirecciones de Auth). Ej.: `http://localhost:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | público | Sí | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | público | Sí | Clave *publishable* (sustituye a la antigua `anon`). Segura en el navegador **solo** porque `anon` no tiene permisos (security-model §5) |
| `SUPABASE_SECRET_KEY` | **servidor** | Sí | Clave *secret* (sustituye a `service_role`). Usada exclusivamente por `lib/supabase/public-rpc.ts` |
| `IP_HASH_SECRET` | **servidor** | Sí | Secreto HMAC para claves de rate limit (≥ 32 caracteres aleatorios). **En uso desde 0019** (`/i/{token}` y confirmación); sin él, esas páginas fallan con un error de configuración. Generar uno distinto por entorno |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | **servidor** | Sí en producción (self-hosting, ADR-025) | Clave estable para cifrado de Server Actions (32 bytes base64) |
| `EMAIL_API_KEY`, `EMAIL_FROM` | **servidor** | Aún no (el código no las usa) | Envío de invitaciones a miembros por API HTTP del proveedor |

Reglas:
- Validación al arrancar con zod en `src/lib/env.ts`, separando `serverEnv` (módulo `server-only`) de `publicEnv`. Falta o formato inválido → error claro en build/arranque.
- Ninguna variable de servidor lleva prefijo `NEXT_PUBLIC_`.
- `.env.local` (ignorado por Git) para desarrollo; `.env.example` versionado con nombres y descripciones, **sin valores** (requiere `!.env.example` en `.gitignore`).
- Los secretos de producción se configuran en el panel de Hostinger (variables de entorno de la aplicación); nunca en el repositorio ni en logs.
- La configuración SMTP de Supabase Auth (AP-02) se hace en el panel de Supabase, no en variables de la app.

## 4. Configuración de Supabase por entorno

Gestionada como código en `supabase/` cuando sea posible:

| Elemento | Dónde |
|---|---|
| Tablas, RLS, funciones, triggers, buckets y políticas de Storage | `supabase/migrations/*.sql` |
| Auth: confirmación de correo obligatoria, URLs de redirección permitidas (`/auth/confirm`), plantillas de correo con `token_hash` | `supabase/config.toml` (local) + panel (cloud), documentado en `docs/deployment/` |
| Claves API nuevas (publishable/secret) y claves de firma JWT asimétricas | Panel de Supabase (ADR-003) |
| Datos de desarrollo | `supabase/seed.sql` (ficticios) |

Flujo de migraciones: `supabase migration new` → SQL → `supabase db push` al proyecto `dev` → pruebas RLS → `supabase gen types` → commit. Como es el mismo proyecto de producción (ADR-034), cada `db push` requiere **autorización** y, con clientes, un respaldo previo.

## 5. Scripts npm previstos

| Script | Comando | Iteración |
|---|---|---|
| `dev` / `build` / `start` / `lint` | existentes | — |
| `typecheck` | `next typegen && tsc --noEmit` | Base técnica (implementado) |
| `test` / `test:watch` | `vitest run --project unit` | Implementado (cuentas) |
| `test:integration` | `vitest run --project integration` (Supabase dev; requiere `INTEGRATION_ALLOWED_PROJECT_REF`) | Implementado (cuentas) |
| `test:e2e` | `playwright test` (levanta `npm run dev`; escritorio + móvil) | Implementado (cuentas) |
| `db:link` / `db:new` / `db:push` | `supabase link` / `supabase migration new` / `supabase db push --remote` | Implementado (ver `supabase-setup.md`) |
| `db:types` | `supabase gen types --lang typescript --remote --schema public > src/lib/supabase/database.types.ts` | Implementado |
| `db:test` | pruebas pgTAP contra `dev` (comando exacto según versión del CLI) | Base de datos |

## 6. Estrategia de despliegue

### 6.1 Principios
- **Portabilidad:** `next build` + `next start`; sin APIs propietarias (ADR-022).
- **Sin dependencia de funciones de pago de Supabase**: todo funciona con Supabase Free. Los costos previstos son el hosting en Hostinger (AP-01) y el dominio.
- **Despliegues reproducibles:** rama `main` = producción; ramas de trabajo = previsualizaciones (si el hosting lo ofrece).
- **Migraciones antes que código:** las migraciones deben ser compatibles hacia atrás para la versión anterior de la app (añadir antes de quitar).

### 6.2 Flujo propuesto (pasos en `docs/deployment/production.md`)
```
rama de trabajo ─▶ lint + typecheck + test (+ e2e) en local contra Supabase dev
merge a main ─▶ supabase db push a prod (manual y autorizado)
            ─▶ despliegue en Hostinger (carga de archivos o Git, si se autoriza un remoto): npm ci → npm run build → npm run start
            ─▶ verificación (página pública, login, RSVP de prueba)
```
El CI remoto (p. ej. GitHub Actions) solo se configurará si se autoriza un repositorio remoto.

### 6.3 Límites del plan Free a vigilar

| Recurso | Límite aproximado (verificar al crear el proyecto) | Mitigación en la arquitectura |
|---|---|---|
| Base de datos | 500 MB | Sin blobs en la base; JSON de configuración acotado |
| Storage | 1 GB | WebP redimensionado en cliente; 60 MB/evento (D-05) |
| Egress | Cuota mensual limitada | Imágenes 800 px por defecto en móvil; caché de CDN de Storage |
| Inactividad | Pausa tras ~7 días sin actividad | Riesgo para producción; considerar plan de pago al tener clientes |
| Copias de seguridad | No gestionadas para descarga en Free | Volcado manual periódico con `supabase db dump` |
| Correo de Auth | Muy pocos correos por hora con el SMTP integrado | SMTP propio (AP-02) |
| Proyectos | 2 activos | dev + prod; sin staging (ADR-026) |

### 6.4 Hosting de la aplicación
**Hostinger, hosting gestionado de aplicaciones Node.js** (AP-01, AP-05, ADR-025). Antes de la primera publicación se ejecuta la lista de verificación de ADR-025 (versión de Node, Next 16, variables, IP del cliente, instancias, memoria, logs, HTTPS). Plan B: VPS.

```
Internet ─▶ proxy/TLS gestionado por Hostinger ─▶ next start (Node) ─▶ Supabase prod (HTTPS)
```
