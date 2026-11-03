# Estructura de carpetas

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Estructura objetivo del MVP. Se crea **de forma incremental**: cada carpeta aparece en la iteración que la necesita (no se generan carpetas vacías por adelantado).
> Los nombres de rutas son definitivos para el MVP; los nombres de archivos internos son orientativos.

## Árbol

```
invitaciones/
├── CLAUDE.md                      # Reglas del proyecto
├── AGENTS.md                      # Reglas de agente generadas por Next (no editar el bloque)
├── docs/                          # Documentación (product, ux, architecture, database, security, roadmap, deployment)
├── public/                        # Estáticos públicos (favicon, imágenes de marketing, previews de plantillas)
├── supabase/
│   ├── config.toml                # Configuración del CLI / entorno local
│   ├── migrations/                # Migraciones SQL versionadas (tablas, RLS, funciones, Storage)
│   ├── tests/                     # Pruebas SQL de RLS y funciones (pgTAP vía `supabase test db`)
│   └── seed.sql                   # Datos de desarrollo (nunca datos reales)
├── e2e/                           # Pruebas Playwright
├── src/
│   ├── proxy.ts                   # Next 16 Proxy: refresco de sesión + redirección optimista
│   ├── instrumentation.ts         # onRequestError: registro centralizado de errores
│   ├── app/                       # SOLO enrutamiento y composición
│   │   ├── layout.tsx             # Layout raíz mínimo (lang="es", fuentes de la app)
│   │   ├── global-error.tsx
│   │   ├── not-found.tsx
│   │   ├── robots.ts              # Disallow /app, /operator, /e, /i (S-10)
│   │   ├── (marketing)/
│   │   │   └── page.tsx           # "/" landing mínima con contacto de ventas
│   │   ├── (auth)/                # Páginas de autenticación (layout centrado)
│   │   │   ├── login/page.tsx
│   │   │   ├── signup/page.tsx
│   │   │   ├── verify-email/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   └── reset-password/page.tsx
│   │   ├── auth/
│   │   │   ├── confirm/route.ts   # GET: verifyOtp(token_hash) → redirección
│   │   │   └── signout/route.ts   # POST: cierre de sesión
│   │   ├── app/                   # Panel  →  /app/**
│   │   │   ├── layout.tsx         # Shell del panel (navegación); sesión dentro de <Suspense>
│   │   │   ├── page.tsx           # Redirige a la última organización
│   │   │   ├── error.tsx
│   │   │   ├── invitations/[token]/page.tsx      # Aceptar invitación de miembro
│   │   │   └── [orgId]/
│   │   │       ├── page.tsx                      # Lista de eventos
│   │   │       ├── settings/page.tsx             # Nombre de la organización
│   │   │       ├── members/page.tsx              # Miembros e invitaciones (owner)
│   │   │       └── events/
│   │   │           ├── new/page.tsx
│   │   │           └── [eventId]/
│   │   │               ├── layout.tsx            # Pestañas del evento
│   │   │               ├── page.tsx              # Dashboard (F-16)
│   │   │               ├── settings/page.tsx     # Datos, fecha límite, RSVP abierto, WhatsApp, ciclo de vida
│   │   │               ├── template/page.tsx     # Galería de plantillas (F-05)
│   │   │               ├── editor/page.tsx       # Personalización y secciones (F-06/F-07)
│   │   │               ├── media/page.tsx        # Biblioteca de imágenes (F-08)
│   │   │               ├── guests/
│   │   │               │   ├── page.tsx          # Lista, filtros, WhatsApp, QR (F-09/F-14/F-15)
│   │   │               │   ├── import/page.tsx   # Importación CSV
│   │   │               │   └── [groupId]/page.tsx
│   │   │               ├── responses/page.tsx    # Confirmaciones: respuestas y por revisar (?tab=review) (F-11/F-13, UX-06)
│   │   │               └── preview/page.tsx      # Vista previa privada de la invitación
│   │   ├── operator/              # Panel interno del operador  →  /operator/**
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx           # Búsqueda y habilitación de eventos (F-03)
│   │   ├── (public)/              # Invitación pública (layout propio, sin chrome del panel)
│   │   │   ├── layout.tsx
│   │   │   ├── e/[slug]/page.tsx  # Enlace genérico
│   │   │   └── i/[token]/page.tsx # Enlace personalizado
│   │   └── api/                   # Route Handlers (respuestas no-HTML)
│   │       └── events/[eventId]/
│   │           ├── qr/route.ts                   # QR del enlace genérico
│   │           ├── groups/[groupId]/qr/route.ts  # QR del grupo
│   │           ├── guests/export/route.ts        # CSV de invitados/confirmaciones (S-13)
│   │           └── guests/import-template/route.ts
│   ├── features/                  # Módulos de negocio (uno por área funcional)
│   │   ├── auth/
│   │   ├── organizations/         # organizaciones, miembros, invitaciones de miembros
│   │   ├── operator/              # habilitación comercial
│   │   ├── events/                # eventos, ciclo de vida, fecha límite, slug
│   │   ├── invitation/            # configuración de invitación (tema, secciones), editor
│   │   ├── media/                 # imágenes
│   │   ├── guests/                # grupos, invitados, importación/exportación, WhatsApp, QR
│   │   ├── rsvp/                  # confirmaciones (panel) y RSVP abierto (revisión)
│   │   ├── public-invitation/     # lectura pública por slug/token, envío de RSVP, aperturas
│   │   └── stats/                 # dashboard
│   ├── templates/                 # Motor de plantillas
│   │   ├── registry.ts            # Catálogo: id → manifest (tipado)
│   │   ├── renderer/              # InvitationRenderer + componentes de sección base
│   │   ├── fonts.ts               # Catálogo cerrado de fuentes (next/font)
│   │   ├── romantic/              # Bodas (UX-02)
│   │   ├── elegant/               # Bodas y XV formales
│   │   └── celebration/           # XV años
│   ├── components/
│   │   └── ui/                    # Componentes base sin lógica de negocio (Button, Field, Dialog, Badge, EmptyState…)
│   └── lib/                       # Infraestructura compartida
│       ├── env.ts                 # Variables de entorno validadas (públicas y de servidor por separado)
│       ├── supabase/
│       │   ├── server.ts          # createServerClient (cookies) — server-only
│       │   ├── browser.ts         # createBrowserClient — solo para Storage
│       │   ├── proxy.ts           # updateSession() usado por src/proxy.ts
│       │   ├── public-rpc.ts      # Cliente con secret key — server-only, uso restringido (ADR-005)
│       │   └── database.types.ts  # Tipos generados (ADR-024)
│       ├── auth/                  # requireUser, requireOrgRole, requireOperator
│       ├── errors/                # AppError, códigos, toActionError, ActionResult
│       ├── rate-limit/            # Cliente de la función SQL de rate limit + hash de IP
│       ├── http/                  # Obtención de IP del cliente, cabeceras de seguridad
│       └── utils/                 # Fechas (Intl), slug, teléfono E.164, URLs absolutas
├── .env.example                   # Nombres de variables sin valores (requiere excepción en .gitignore)
├── next.config.ts
├── eslint.config.mjs              # + reglas no-restricted-imports por capa
├── vitest.config.ts
├── playwright.config.ts
└── tsconfig.json                  # alias @/* → src/*
```

## Estructura interna de una feature

```
src/features/guests/
├── index.ts          # API pública de la feature (lo que otras capas pueden importar)
├── schemas.ts        # Esquemas zod (cliente + servidor) y tipos inferidos
├── actions.ts        # 'use server' — Server Actions
├── data/             # 'server-only' — DAL: consultas Supabase, mapeo a DTO
│   ├── queries.ts
│   └── mutations.ts
├── domain/           # Lógica pura sin I/O (testeable): estado de grupo, mensaje WhatsApp, mapeo CSV
├── components/       # UI de la feature (Server por defecto; *.client.tsx para Client Components)
└── __tests__/        # Pruebas unitarias Vitest colocadas junto al código
```

Convención: los Client Components usan el sufijo `.client.tsx` para identificarlos en revisión.

## Responsabilidad por directorio

| Directorio | Responsabilidad | No debe contener |
|---|---|---|
| `src/app/` | Rutas, layouts, metadatos, estados `loading`/`error`/`not-found`; composición de componentes de features | Consultas a Supabase, validaciones, reglas de negocio |
| `src/app/(public)/` | Páginas de la invitación pública; layout sin dependencias del panel | Imports de `features/*/data` salvo `public-invitation` |
| `src/app/api/` | Route Handlers para binarios/descargas | Mutaciones que deban ser Server Actions |
| `src/features/*/actions.ts` | Orquestar: sesión → validar → DAL → revalidar → `ActionResult` | Consultas SQL directas, JSX |
| `src/features/*/data/` | Único acceso a Supabase de la feature; autorización + DTO | UI, lectura de `FormData` |
| `src/features/*/domain/` | Reglas puras (cálculos, transformaciones) | I/O, imports de Next o Supabase |
| `src/features/*/schemas.ts` | Contratos de entrada/salida | Lógica con efectos |
| `src/templates/` | Presentación de invitaciones por plantilla; catálogo de fuentes y temas | Acceso a datos, lógica de RSVP (la recibe como componente/props) |
| `src/components/ui/` | Componentes visuales genéricos y accesibles | Conocimiento de entidades de negocio |
| `src/lib/` | Infraestructura transversal | Reglas de negocio de una feature |
| `supabase/migrations/` | Esquema, RLS, funciones, buckets y políticas de Storage | Datos de clientes |
| `supabase/tests/` | Pruebas de aislamiento RLS y de funciones | — |
| `e2e/` | Flujos de usuario de punta a punta | — |
| `docs/` | Decisiones y especificaciones vigentes | — |

## Reglas de imports (aplicadas con ESLint)

1. `src/lib/supabase/public-rpc.ts` solo puede importarse desde `src/features/public-invitation/data/**`.
2. `src/features/*/data/**` no puede importarse desde Client Components (garantizado además por `import 'server-only'`).
3. `src/app/(public)/**` no importa `features/*` distintas de `public-invitation` y `templates` (evita arrastrar código del panel al bundle público).
4. `src/features/*/domain/**` no importa `next/*`, `@supabase/*` ni `react`.
5. Ninguna feature importa la carpeta `data/` de otra feature.

## Cambios previstos sobre el scaffold actual

| Archivo existente | Cambio previsto (en iteraciones de implementación) |
|---|---|
| `src/app/page.tsx` | Se mueve a `src/app/(marketing)/page.tsx` y se reemplaza el contenido de ejemplo |
| `src/app/layout.tsx` | `lang="es"`, metadatos del producto; se mantienen fuentes de la app |
| `.gitignore` | Agregar `!.env.example` (hoy `.env*` también ignora el ejemplo) |
| `next.config.ts` | `experimental.serverActions.bodySizeLimit: '2mb'` (ADR-020), `images.remotePatterns` del dominio de Supabase Storage, cabeceras de seguridad |
| `package.json` | Scripts `test`, `test:e2e`, `typecheck`, `db:types`, `db:migrate` |
