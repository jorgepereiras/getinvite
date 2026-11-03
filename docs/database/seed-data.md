# Datos de semilla

> Estado: **Aprobado v1.0 — 2026-11-03**

## 1. Tipos de datos iniciales

| Tipo | Contenido | Dónde vive | Entornos |
|---|---|---|---|
| **Datos de referencia** | Catálogo `templates` (3 plantillas, 2 por tipo: S-02, UX-02) | **Migración** (`supabase/migrations/`) | dev y prod |
| **Datos de desarrollo** | Usuarios, organizaciones, eventos e invitados ficticios | Script de semilla | **Solo dev** |
| **Operadores de plataforma** | Alta del primer operador | SQL administrativo manual, documentado | dev y prod (manual) |

## 2. Catálogo de plantillas (migración)

| `id` | `name` | `event_types` | `sort_order` |
|---|---|---|---|
| `romantic` | Romantic | `{wedding}` | 1 |
| `elegant` | Elegant | `{wedding,xv}` | 2 |
| `celebration` | Celebration | `{xv}` | 3 |

Conceptos definidos en `docs/ux/invitation-themes.md` (UX-02). Cambiar el catálogo requiere una migración nueva.

## 3. Semilla de desarrollo

### 3.1 Mecanismo
- Desarrollo usa un proyecto Supabase **en la nube** (ADR-026), sin Docker.
- Crear usuarios requiere la API administrativa de Auth (no se insertan filas en `auth.users` con SQL). Por eso la semilla es un **script Node** (`scripts/seed-dev.ts`, iteración de migraciones) que:
  1. Exige `SEED_ALLOWED_PROJECT_REF` y aborta si la URL de Supabase no corresponde a ese proyecto (**protección para no sembrar producción**).
  2. Crea usuarios con la API administrativa (correo confirmado) → el trigger `handle_new_user` crea perfil y organización personal.
  3. Inserta el resto de datos con la *secret key* (solo en esta herramienta de desarrollo, nunca en la app).
  4. Es **idempotente**: busca por correo/slug antes de crear.
- Se ejecuta solo con tu autorización. Reiniciar la base remota de desarrollo (`db reset --linked`) es destructivo y requiere aprobación explícita cada vez.

### 3.2 Usuarios (contraseña común de desarrollo definida en `.env.local`, nunca en el repositorio)

| Correo | Rol | Propósito |
|---|---|---|
| `owner.a@example.test` | owner de Org A | Flujo principal |
| `editor.a@example.test` | editor de Org A | Permisos de editor (F-02) |
| `viewer.a@example.test` | viewer de Org A | Solo lectura |
| `owner.b@example.test` | owner de Org B | Aislamiento entre organizaciones |
| `operator@example.test` | operador de plataforma | Panel de habilitación (F-03) |
| `invitee@example.test` | sin organización (invitación pendiente a Org A) | Aceptar invitación de miembro |

Dominio `example.test` (reservado, no entrega correos).

### 3.3 Eventos

| Evento | Org | Tipo | Estado | Habilitado | Propósito |
|---|---|---|---|---|---|
| `boda-demo` | A | wedding | published | sí | Recorrido completo: secciones llenas, 2 ubicaciones, 4 actividades, 2 mesas de regalos, 1 cuenta bancaria (CLABE de prueba válida), portada y 3 imágenes |
| `xv-demo` | A | xv | draft | no | Borrador: vista previa y "publicar sin habilitación" |
| `boda-cerrada` | A | wedding | published | sí | Fecha límite vencida (RSVP cerrado) |
| `boda-org-b` | B | wedding | published | sí | Datos de otra organización (pruebas de aislamiento) |

### 3.4 Grupos de `boda-demo` (cubren las reglas RN-32 a RN-54)

| Grupo | Pases | Nominales | Estado | Caso |
|---|---|---|---|---|
| Familia Hernández López | 4 | 2 | sin respuesta | Pases libres disponibles |
| Andrea Ruiz | 2 | 1 | confirmado + 1 acompañante | Acompañante |
| Familia Pérez | 3 | 3 | parcial (2 confirmados, 1 pendiente) | Estado parcial |
| Tío Jorge | 1 | 1 | no asiste | Declinado |
| Familia Gómez | 5 | 4 | respondido (3 asisten, 1 no) | Pases libres sin usar; 1 niño |
| Compañeros de trabajo | 2 | 0 | sin respuesta | Grupo sin nominales |

Además: 2 grupos marcados como enviados y 1 abierto; 3 solicitudes de RSVP abierto (`pending_review`), una de ellas con nombre parecido a un grupo existente (S-15).

### 3.5 Tokens
Los tokens se generan aleatoriamente como en producción. Las pruebas E2E obtienen el token del grupo consultando la base con el script, no con valores fijos en el código.

## 4. Datos para pruebas automatizadas
- Las pruebas de RLS e integración crean sus **propias** organizaciones con prefijo `test-<uuid>` y las eliminan al terminar (la base de desarrollo es compartida, ADR-026).
- Ningún dato real de clientes se usa en desarrollo ni en pruebas.

## 5. Producción
- Solo la migración del catálogo de plantillas.
- Primer operador: `insert into public.platform_operators (user_id) values (...)` ejecutado manualmente por el equipo, con autorización, después de que el operador se registre.
