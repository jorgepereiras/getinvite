# Configuración base del proyecto

> Estado: **Borrador v0.1 — pendiente de aprobación**
> Iteración: base técnica (sin servicios externos ni módulos funcionales).

## 1. Requisitos

| Herramienta | Versión |
|---|---|
| Node.js | ≥ 20.9 (desarrollo con 24.x; `engines` en `package.json`) |
| npm | 10+ (verificado con 11.19.1) |

## 2. Inicio rápido

```bash
npm ci                         # instala exactamente lo de package-lock.json
cp .env.example .env.local     # en PowerShell: Copy-Item .env.example .env.local
npm run dev                    # http://localhost:3000
```

En esta iteración solo se usa `NEXT_PUBLIC_SITE_URL` (si falta, se asume `http://localhost:3000`). Las variables de Supabase, seguridad y correo se documentan en `.env.example` pero aún no se leen.

## 3. Scripts

| Script | Comando | Uso |
|---|---|---|
| `dev` | `next dev` | Servidor de desarrollo (Turbopack) |
| `build` | `next build` | Build de producción |
| `start` | `next start` | Servir el build (así corre en Hostinger, ADR-025) |
| `lint` | `eslint` | Reglas de Next + core-web-vitals + TypeScript + reglas del proyecto |
| `lint:fix` | `eslint --fix` | Corrección automática |
| `typecheck` | `next typegen && tsc --noEmit` | Genera los tipos de rutas de Next y verifica TypeScript sin compilar |
| `check` | lint + typecheck + build | Verificación completa antes de un commit o despliegue |

## 4. Configuración aplicada

| Archivo | Configuración |
|---|---|
| `tsconfig.json` | `strict` + `noUncheckedIndexedAccess`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `forceConsistentCasingInFileNames`; alias `@/*` → `src/*` |
| `next.config.ts` | `cacheComponents`, `partialPrefetching` (del scaffold), `poweredByHeader: false`, cabeceras de seguridad base y `Referrer-Policy: no-referrer` en `/i/*`; Tailwind vía `@tailwindcss/turbopack` |
| `eslint.config.mjs` | `no-explicit-any` como error (CLAUDE.md), `react/no-danger` como error (sin HTML arbitrario), `consistent-type-imports` |
| `src/app/globals.css` | Tokens del panel en `@theme` (colores, tipografía, radios, sombras, movimiento). La paleta por defecto de Tailwind se elimina (`--color-*: initial`): solo existen los colores aprobados. Foco visible doble y `prefers-reduced-motion` |
| `src/app/layout.tsx` | `lang="es-MX"`, fuentes Fraunces e Instrument Sans (`next/font`, auto-hospedadas), metadatos con plantilla de título, `metadataBase`, enlace "Saltar al contenido" |
| `.gitignore` | Se versiona `.env.example` (`!.env.example`) |

Pendiente para iteraciones posteriores (documentado en la arquitectura): Content-Security-Policy completa (depende del dominio de Supabase), `experimental.serverActions.bodySizeLimit` (importación CSV), `images.remotePatterns` (Storage), `proxy.ts` (sesión), reglas `no-restricted-imports` por capa (cuando existan los módulos).

## 5. Estructura creada

```
src/
├── instrumentation.ts            # onRequestError: log JSON sin tokens ni datos personales
├── app/
│   ├── layout.tsx                # Layout raíz
│   ├── globals.css               # Tokens del panel
│   ├── (marketing)/page.tsx      # Página inicial TEMPORAL
│   ├── not-found.tsx             # 404 global
│   ├── error.tsx                 # Límite de errores raíz (retry + código digest)
│   ├── global-error.tsx          # Fallo del layout raíz
│   └── robots.ts                 # Disallow de panel e invitaciones (S-10)
├── components/ui/                # Componentes base (sin lógica de negocio)
│   ├── button.tsx                # Button + buttonClasses (primary, secondary, ghost, danger, celebrate; md/sm; loading)
│   ├── link-button.tsx           # <Link> con aspecto de botón
│   ├── badge.tsx                 # Badge por tono (estado siempre con texto/icono)
│   ├── card.tsx
│   ├── inline-alert.tsx          # info/success/warning/danger (role status/alert)
│   ├── empty-state.tsx
│   ├── skeleton.tsx              # brillo desactivado con reduce motion
│   ├── spinner.tsx
│   ├── field.tsx                 # Field + TextInput (Client Component: render prop)
│   ├── status-page.tsx           # Pantalla de estados no felices (404, error, enlace no válido)
│   └── icons.tsx                 # Iconos SVG propios de trazo 1.5
└── lib/
    ├── brand.ts                  # BRAND_NAME = "getinvite", BRAND_SLOGAN (UX-01)
    ├── env.ts                    # publicEnv.siteUrl (validación con zod llegará con Supabase)
    ├── errors/digest.ts          # Extrae el digest de errores (UI y logs)
    └── utils/cn.ts               # Unión de clases sin dependencias
```

Convenciones:
- Archivos en `kebab-case`; componentes exportados con nombre (`export function Button`), salvo los archivos de convención de Next (`page`, `layout`, `error`…) que usan `export default`.
- Componentes de servidor por defecto; `"use client"` solo cuando hay interacción o hooks (`error.tsx`, `global-error.tsx`, `field.tsx`).
- Las carpetas de `features/`, `templates/`, `supabase/` y las rutas del panel se crearán en las iteraciones que las necesiten (`folder-structure.md`).

## 6. Dependencias

> Actualización (iteración Supabase): se instalaron `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `server-only` y `supabase` (CLI, dev). Ver [`supabase-setup.md`](./supabase-setup.md).

**No se instaló ninguna dependencia nueva** en esta iteración. Todo lo necesario (Next, React, Tailwind, ESLint, TypeScript) venía del scaffold.

| Dependencia aprobada (ADR) | Se instalará en | Motivo de espera |
|---|---|---|
| `zod`, `server-only` | Iteración de autenticación/Supabase | Sin formularios ni módulos de servidor todavía |
| `@supabase/supabase-js`, `@supabase/ssr`, `supabase` (CLI) | Iteración de base de datos | Sin servicios externos en esta iteración |
| `vitest`, `@playwright/test` | Primera iteración con lógica de dominio / flujos | Sin lógica que probar todavía |
| `qrcode`, `papaparse` | Iteraciones de QR e importación | — |

Se descartaron `clsx`/`tailwind-merge` (basta `cn()` propio) y librerías de iconos (iconos SVG propios).

## 7. Cambios respecto al scaffold

- Eliminados: `src/app/page.tsx` (contenido de ejemplo, reemplazado por `(marketing)/page.tsx`) y `public/{file,globe,next,vercel,window}.svg` (recursos de ejemplo sin uso). Recuperables desde el historial de Git.
- `src/app/favicon.ico` sigue siendo el de Next: se reemplazará con el monograma de getinvite cuando existan versiones vectoriales del logotipo (UX-01).

## 8. Verificación (2026-11-03)

| Verificación | Resultado |
|---|---|
| `npm run lint` | Sin errores ni advertencias |
| `npm run typecheck` | Sin errores |
| `npm run build` | Correcto; `/`, `/_not-found` y `/robots.txt` prerenderizadas como estáticas |
| `npm run dev` | `GET /` → 200 (contenido y `lang="es-MX"`); `GET /no-existe` → 404 con la página propia; `GET /robots.txt` → reglas esperadas; cabeceras de seguridad presentes; `/i/*` con `Referrer-Policy: no-referrer`; sin `X-Powered-By` |
