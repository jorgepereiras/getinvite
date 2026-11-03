# Diagrama entidad-relación

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Detalle de columnas, restricciones e índices en [`schema.md`](./schema.md). Se muestran las columnas clave; se omiten las de auditoría (`created_at`, `updated_at`, `created_by`, `updated_by`) presentes en casi todas las tablas.

## 1. Identidad y organizaciones

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 (cascade)"
    AUTH_USERS ||--o| PLATFORM_OPERATORS : "es operador"
    PROFILES ||--o{ ORGANIZATION_MEMBERS : "pertenece"
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : "tiene"
    ORGANIZATIONS ||--o{ ORGANIZATION_INVITATIONS : "invita"
    ORGANIZATIONS ||--o{ EVENTS : "administra (restrict)"
    PROFILES }o--o| ORGANIZATIONS : "last_organization_id"

    AUTH_USERS {
        uuid id PK
        text email
    }
    PROFILES {
        uuid id PK,FK
        text email
        text full_name
        uuid last_organization_id FK
    }
    PLATFORM_OPERATORS {
        uuid user_id PK,FK
        text note
    }
    ORGANIZATIONS {
        uuid id PK
        text name
        boolean is_personal
    }
    ORGANIZATION_MEMBERS {
        uuid organization_id PK,FK
        uuid user_id PK,FK
        org_role role
    }
    ORGANIZATION_INVITATIONS {
        uuid id PK
        uuid organization_id FK
        text email
        org_role role
        bytea token_hash UK
        member_invitation_status status
        timestamptz expires_at
    }
    EVENTS {
        uuid id PK
        uuid organization_id FK
    }
```

## 2. Evento e invitación

```mermaid
erDiagram
    TEMPLATES ||--o{ EVENTS : "usa (restrict)"
    EVENTS ||--|| EVENT_ENABLEMENTS : "habilitación"
    EVENTS ||--|{ EVENT_SECTIONS : "11 secciones"
    EVENTS ||--o{ EVENT_MEDIA : "imágenes"
    EVENT_MEDIA |o--o| EVENTS : "cover_media_id (set null)"
    EVENTS ||--o{ EVENT_LOCATIONS : "ubicaciones"
    EVENTS ||--o{ EVENT_SCHEDULE_ITEMS : "itinerario"
    EVENT_LOCATIONS |o--o{ EVENT_SCHEDULE_ITEMS : "location_id (set null)"
    EVENTS ||--o{ GIFT_REGISTRIES : "mesas de regalos"
    EVENTS ||--o{ GIFT_BANK_ACCOUNTS : "cuentas (privado)"

    TEMPLATES {
        text id PK
        text name
        event_type_array event_types
        template_status status
    }
    EVENTS {
        uuid id PK
        uuid organization_id FK
        event_type type
        text name "privado"
        text slug UK
        event_status status
        text timezone
        timestamp starts_at_local
        timestamptz starts_at
        timestamptz rsvp_deadline
        text template_id FK
        jsonb theme
        uuid cover_media_id FK
        boolean open_rsvp_enabled
        timestamptz published_at
        timestamptz deleted_at
        integer version
    }
    EVENT_ENABLEMENTS {
        uuid event_id PK,FK
        boolean is_enabled
        timestamptz enabled_until
        text reference "solo operador"
    }
    EVENT_SECTIONS {
        uuid id PK
        uuid event_id FK
        section_type type
        boolean is_visible
        smallint sort_order
        jsonb content
    }
    EVENT_MEDIA {
        uuid id PK
        uuid event_id FK
        text path_large
        text path_small
        integer bytes
        text alt_text
        smallint gallery_position
    }
    EVENT_LOCATIONS {
        uuid id PK
        uuid event_id FK
        text name
        text address
        text maps_url
        text waze_url
    }
    EVENT_SCHEDULE_ITEMS {
        uuid id PK
        uuid event_id FK
        uuid location_id FK
        timestamp starts_at_local
        text title
    }
    GIFT_REGISTRIES {
        uuid id PK
        uuid event_id FK
        text name
        text url
    }
    GIFT_BANK_ACCOUNTS {
        uuid id PK
        uuid event_id FK
        text holder_name
        text bank_name
        text clabe
        text account_number
    }
```

## 3. Invitados y confirmaciones

```mermaid
erDiagram
    EVENTS ||--o{ GUEST_GROUPS : "grupos"
    GUEST_GROUPS ||--o{ GUESTS : "nominales y acompañantes"
    GUEST_GROUPS ||--o{ RSVP_RESPONSES : "historial"
    EVENTS ||--o{ OPEN_RSVP_SUBMISSIONS : "RSVP abierto"
    OPEN_RSVP_SUBMISSIONS }o--o| GUEST_GROUPS : "resulting_group_id (set null)"

    GUEST_GROUPS {
        uuid id PK
        uuid event_id FK
        text name
        smallint passes
        text phone_e164 "privado"
        text label "privado"
        text internal_notes "privado"
        text access_token UK
        timestamptz sent_at
        timestamptz first_opened_at
        integer open_count
    }
    GUESTS {
        uuid id PK
        uuid group_id FK
        uuid event_id FK
        guest_kind kind
        text full_name
        boolean is_child
        rsvp_status rsvp_status
        text dietary_notes
        rsvp_source response_source
    }
    RSVP_RESPONSES {
        uuid id PK
        uuid group_id FK
        uuid event_id FK
        rsvp_source source
        uuid submitted_by FK
        smallint attending_count
        text message
        jsonb snapshot
    }
    OPEN_RSVP_SUBMISSIONS {
        uuid id PK
        uuid event_id FK
        text full_name
        smallint attendees
        boolean attending
        open_rsvp_status status
        uuid resulting_group_id FK
    }
    RATE_LIMIT_BUCKETS {
        text key PK
        timestamptz window_start PK
        integer hits
    }
```

## 4. Cardinalidades y reglas clave

| Relación | Cardinalidad | Al eliminar el padre |
|---|---|---|
| `auth.users` → `profiles` | 1:1 | cascade |
| `organizations` → `organization_members` / `organization_invitations` | 1:N | cascade |
| `organizations` → `events` | 1:N | **restrict** (no se elimina una organización con eventos) |
| `templates` → `events` | 1:N | **restrict** |
| `events` → `event_enablements` | 1:1 | cascade |
| `events` → `event_sections` | 1:11 (exactamente una por tipo) | cascade |
| `events` → `event_media`, `event_locations`, `event_schedule_items`, `gift_registries`, `gift_bank_accounts`, `guest_groups`, `open_rsvp_submissions` | 1:N | cascade |
| `event_media` → `events.cover_media_id` | 0..1 | set null |
| `event_locations` → `event_schedule_items.location_id` | 0..N | set null (solo esa columna) |
| `guest_groups` → `guests`, `rsvp_responses` | 1:N | cascade |
| `guest_groups` → `open_rsvp_submissions.resulting_group_id` | 0..N | set null |
| usuarios → columnas `created_by`, `updated_by`, `submitted_by`, `reviewed_by`, `invited_by`, `accepted_by` | — | set null |

FK compuestas que impiden mezclar eventos: `guests (group_id, event_id)`, `rsvp_responses (group_id, event_id)` → `guest_groups (id, event_id)`; `event_schedule_items (location_id, event_id)` → `event_locations (id, event_id)`.

## 5. Evolución (no incluida)

```mermaid
erDiagram
    GUEST_GROUPS ||--o{ CHECK_INS : "llegadas (futuro)"
    GUESTS |o--o{ CHECK_INS : "persona (futuro)"
    ORGANIZATIONS ||--o{ SUBSCRIPTIONS : "plan (futuro)"
    PLANS ||--o{ SUBSCRIPTIONS : "catálogo (futuro)"
    SUBSCRIPTIONS |o--o{ EVENT_ENABLEMENTS : "origen de habilitación (futuro)"
```
