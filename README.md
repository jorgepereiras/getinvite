# getinvite — la ocasión lo amerita

Plataforma SaaS para crear invitaciones digitales de bodas y XV años, administrar invitados por grupo familiar y recibir confirmaciones de asistencia.

Stack: Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 · Supabase (Auth, PostgreSQL con RLS, Storage).

## Inicio rápido

```bash
npm ci
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npm run dev                  # http://localhost:3000
```

Verificación completa: `npm run check` (lint + typecheck + build).

## Documentación

- Reglas del proyecto: [`CLAUDE.md`](./CLAUDE.md)
- Producto: [`docs/product/`](./docs/product/)
- Arquitectura y configuración: [`docs/architecture/`](./docs/architecture/) — empieza por [`project-setup.md`](./docs/architecture/project-setup.md)
- Base de datos: [`docs/database/`](./docs/database/)
- UX/UI: [`docs/ux/`](./docs/ux/)
- Seguridad: [`docs/security/`](./docs/security/) — políticas, pendientes y respuesta a incidentes
- Despliegue: [`docs/deployment/`](./docs/deployment/) — guía de producción, respaldos y mantenimiento
