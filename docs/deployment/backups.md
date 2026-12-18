# Respaldos y restauración

> Iteración C-5 (2026-12-18). **La restauración aún no se ha ensayado: hacerlo antes del lanzamiento.** Un respaldo sin ensayar no es una garantía.

## 1. Qué cubre cada cosa

| Contenido | Respaldo |
|---|---|
| Esquema, RLS y funciones | Git (`supabase/migrations/`) |
| Datos, **incluidos usuarios de Auth** | `supabase db dump` (Free) o respaldo diario automático (Pro: 7 días) |
| Archivos de fotos | **Ninguno lo cubre.** El volcado guarda solo sus registros. Se necesita una copia aparte del bucket (pendiente) |
| Configuración de Auth, SMTP y variables | Manual: `production.md` §2 y §3, y el gestor de contraseñas |

## 2. Respaldo manual

El CLI ejecuta `pg_dump` en un contenedor: Docker debe estar abierto.

```bash
DIR="<carpeta cifrada fuera del repositorio>/$(date +%Y-%m-%d)"; mkdir -p "$DIR"
npx supabase db dump --remote=<ref> --role-only -f "$DIR/roles.sql"
npx supabase db dump --remote=<ref> -f "$DIR/schema.sql"
npx supabase db dump --remote=<ref> --data-only --use-copy -f "$DIR/data.sql"
```

- `data.sql` contiene **datos personales, bancarios y hashes de contraseñas**: guardarlo cifrado, con acceso mínimo y fuera del repositorio y de carpetas compartidas.
- Comprobar que los tres archivos no están vacíos.
- Frecuencia propuesta: diaria con eventos activos, siempre antes de una migración. Conservar 30 días (decisión del 2026-12-18).

## 3. Restauración en un proyecto nuevo

Nunca sobre el proyecto con problemas: se restaura aparte, se verifica y después se cambia la app.

1. Crear un proyecto vacío y obtener su cadena de conexión.
2. Cargar en una sola transacción:
   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "<cadena de conexión>"
   ```
   `replica` evita que los triggers actúen durante la carga (por ejemplo, crear otra organización por cada usuario).
3. El historial de migraciones no viaja en el volcado: revisarlo con `npx supabase migration list --remote=<ref>` y marcarlas como aplicadas antes de volver a usar `db push`.
4. Verificar que existen el bucket `event-media` y sus políticas, y volver a subir los archivos.
5. Configurar Auth, actualizar las variables y **recompilar**. Los usuarios deberán iniciar sesión otra vez.
6. Comparar conteos de organizaciones, eventos, grupos e invitados con el origen y pasar la lista de `production.md` §6.

## 4. Ensayo

| Fecha | Origen | Duración | Resultado |
|---|---|---|---|
| — | — | — | Pendiente |
