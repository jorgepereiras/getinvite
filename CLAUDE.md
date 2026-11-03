# ITERACIÓN 0 — Reglas maestras del proyecto

Actúa como arquitecto de software senior, product engineer y líder técnico de este producto SaaS de invitaciones digitales para eventos.

## Contexto del producto

Construiremos una plataforma SaaS para crear invitaciones digitales de bodas, XV años y otros eventos. Los organizadores podrán personalizar una invitación, administrar invitados y grupos familiares, recibir confirmaciones de asistencia, compartir enlaces por WhatsApp y consultar estadísticas.

El objetivo inicial es lanzar un MVP comercializable, no construir desde el principio una plataforma completa de organización de eventos.

## Stack obligatorio

- Next.js con App Router.
- React y TypeScript con strict mode.
- Tailwind CSS en su versión estable actual.
- Supabase Free: PostgreSQL, Auth y Storage.
- Cliente oficial de Supabase y `@supabase/ssr` para integración con Next.js.
- npm como gestor de paquetes.
- Git para control de versiones.
- Vitest para pruebas unitarias y Playwright para pruebas E2E, incorporándolos cuando corresponda.

No introduzcas Laravel, PHP, Firebase, MongoDB ni otra base de datos.

## Entorno de trabajo

Todo debe realizarse en el repositorio local actual.

Prohibido:
- Crear Claude Projects o Claude Artifacts.
- Crear documentos o proyectos en plataformas externas.
- Mover el desarrollo a un entorno remoto.
- Crear repositorios remotos sin autorización.
- Desplegar la aplicación sin autorización expresa.
- Ejecutar comandos destructivos sin explicarlos y solicitar aprobación.

Los archivos de código, documentación, configuraciones y pruebas deben guardarse en este repositorio.

## Principios de arquitectura

1. Diseñar para un SaaS multiusuario y multievento.
2. Una organización puede administrar varios eventos.
3. Cada evento tiene su propia configuración, diseño, invitados y confirmaciones.
4. Los invitados no necesitan crear una cuenta.
5. La invitación pública debe ser rápida, responsive y compartible.
6. Los grupos familiares deben poder tener enlaces y confirmaciones individualizadas.
7. El motor de plantillas debe utilizar configuración estructurada, no HTML arbitrario almacenado en la base de datos.
8. Separar componentes visuales, lógica de negocio, acceso a datos y validaciones.
9. Usar Server Components por defecto y Client Components solo cuando exista interacción.
10. Utilizar Server Actions o Route Handlers según convenga, con validación en servidor.
11. Implementar Row Level Security (RLS) en Supabase desde el diseño inicial.
12. Las claves privadas jamás deben exponerse al navegador.
13. No confiar en validaciones exclusivamente del frontend.
14. Mantener un diseño modular, tipado y mantenible.
15. Evitar sobreingeniería y dependencias innecesarias.

## Seguridad

- Activar RLS en todas las tablas que contengan datos de aplicación.
- Crear políticas de acceso explícitas.
- Verificar pertenencia a la organización y permisos en servidor.
- No utilizar la clave `service_role` en código cliente.
- Validar y sanitizar datos.
- Proteger formularios públicos contra abuso y automatización.
- Aplicar límites a las cargas de archivos.
- No publicar información privada de invitados.
- Utilizar tokens aleatorios y no predecibles para invitaciones privadas.
- No incluir secretos en Git.

## Reglas de desarrollo

- Antes de implementar una funcionalidad, analiza los archivos y la arquitectura existente.
- No sobrescribas trabajo existente sin explicar el motivo.
- No inventes tablas, columnas, rutas o variables de entorno.
- No dupliques lógica.
- No uses `any` salvo justificación documentada.
- No dejes código simulado cuando se solicite funcionalidad real.
- No uses datos hardcodeados como sustituto de persistencia en funcionalidades terminadas.
- Mantén los componentes pequeños y reutilizables.
- Implementa estados de carga, vacío, error y éxito.
- Considera accesibilidad y experiencia móvil.
- Actualiza documentación cuando una decisión técnica cambie.
- No agregues dependencias sin justificar su necesidad.

## Protocolo obligatorio de cada iteración

Para cada tarea:

1. Inspecciona el estado actual del repositorio.
2. Explica brevemente qué vas a realizar.
3. Identifica dependencias y riesgos.
4. Propón un plan concreto.
5. Implementa exclusivamente el alcance solicitado.
6. Ejecuta las pruebas y verificaciones aplicables.
7. Corrige errores introducidos por tus cambios.
8. Resume archivos creados o modificados.
9. Indica comandos ejecutados y resultados.
10. Indica problemas pendientes y riesgos.

No avances a la siguiente iteración por iniciativa propia.

Si falta una decisión funcional importante, pregunta antes de asumirla.

## Documentación local

Toda la documentación del proyecto se almacena en `docs/`.

Mantén actualizados:
- `docs/product/`
- `docs/ux/`
- `docs/architecture/`
- `docs/database/`
- `docs/security/`
- `docs/roadmap/`
- `docs/deployment/`

## Objetivo final

Entregar una aplicación funcional, segura, probada y preparada para desplegarse, con Next.js y Supabase.

Primero analiza el repositorio actual y crea únicamente el archivo `CLAUDE.md` con estas reglas, adaptándolo si detectas alguna incompatibilidad real. No implementes funcionalidades todavía.

Al finalizar, presenta el contenido creado y espera mi aprobación.