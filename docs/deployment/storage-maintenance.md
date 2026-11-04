# Mantenimiento de Storage

> Procedimientos operativos del bucket `event-media`. **Toda ejecución con `--apply` requiere autorización expresa** y se ejecuta primero en simulación. Contexto: `docs/database/storage.md`.

## Limpieza de archivos huérfanos

Huérfano: archivo con antigüedad ≥ 24 h que no está registrado en `event_media` ni aparece en la versión publicada de su evento (p. ej. subidas interrumpidas, fotos eliminadas tras volver a publicar, eventos borrados definitivamente).

```bash
# 1) Simulación: solo lista (no borra nada)
npm run storage:orphans

# 2) Opcional: antigüedad mínima mayor (nunca menor a 24 h)
npm run storage:orphans -- --min-age-hours=72

# 3) Eliminar (con autorización)
npm run storage:orphans -- --apply
```

- Script: `scripts/storage-orphans.mjs`. Lee `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SECRET_KEY` de `.env.local` (`node --env-file`); muestra el *project ref* antes de actuar.
- Usa la RPC `list_orphan_media` (solo `service_role`) y borra con la **API de Storage** en lotes de 100 (nunca con SQL sobre `storage.objects`).
- Frecuencia sugerida: mensual, o cuando el uso de Storage supere el 70 % del plan.

## Monitoreo del plan gratuito

Revisar mensualmente en el panel de Supabase → *Usage*:

| Métrica | Límite Free | Alerta |
|---|---|---|
| Storage size | 1 GB | > 700 MB |
| Egress (uncached) | 5 GB/mes | > 3.5 GB |
| Cached egress | 5 GB/mes | > 3.5 GB |

Si se alcanza la alerta: ejecutar la limpieza de huérfanos y evaluar el paso a Pro (decisión del negocio).
