# Flujos de datos

> Estado: **Aprobado v1.0 — 2026-11-03**
>
> Nombres de funciones SQL y tablas son **conceptuales**; los definitivos se fijan en `docs/database/`.

## 1. Petición autenticada al panel (lectura)

```
Navegador ──GET /app/{orgId}/events/{eventId}/guests──▶ proxy.ts
   proxy.ts: updateSession() → refresca cookies si el token expiró
             sin sesión → redirect /login?next=...
   ▼
Layout del panel: shell estático (prerenderizado)
   └─ <Suspense fallback={<Skeleton/>}>
        GuestsPage (Server Component)
          └─ features/guests/data/queries.listGroups(eventId, filtros)
               ├─ requireUser()            → getClaims() (JWT válido)
               ├─ requireEventRole(eventId, ['owner','editor','viewer'])
               ├─ supabase.from(...).select(campos) → PostgREST → RLS
               └─ map → GroupListItemDTO[]
          └─ <GroupTable groups={dto}/>  (Server) + <WhatsAppButton/> (Client)
```

Estados: `loading.tsx`/fallback de Suspense (carga), `EmptyState` (sin grupos), `error.tsx` (no esperado), `notFound()` si el evento no existe o no es accesible (no se distingue para no filtrar existencia).

## 2. Mutación desde el panel (Server Action)

```
<form action={createGroupAction}>  (useActionState)
   │ FormData
   ▼
features/guests/actions.ts  ('use server')
   1. requireUser()
   2. createGroupSchema.safeParse(formData) ── falla → { ok:false, code:'VALIDATION', fieldErrors }
   3. data/mutations.createGroup(eventId, input)
        ├─ requireEventRole(eventId, ['owner','editor'])  ── falla → AppError('FORBIDDEN')
        └─ supabase.rpc / insert (JWT usuario, RLS)        ── error PG → AppError mapeado
   4. revalidatePath(...) o refresh()  (no hay caché de datos en el MVP; si se introduce, updateTag)
   5. return { ok:true, data:{ groupId } }
   ▼
UI: muestra éxito / errores por campo; la ruta se re-renderiza en el mismo viaje
```

Todo error inesperado se registra vía `instrumentation.ts` (`onRequestError`) y la acción devuelve `INTERNAL` con mensaje genérico.

## 3. Autenticación

### 3.1 Registro y verificación
```
signup form ─▶ Server Action signUp → supabase.auth.signUp({ emailRedirectTo: SITE_URL/auth/confirm })
Supabase Auth ─▶ correo con enlace ?token_hash=…&type=signup
Navegador ─▶ GET /auth/confirm (Route Handler)
   verifyOtp({ token_hash, type }) → cookies de sesión
   (trigger SQL al crear usuario: perfil + organización personal con rol owner — RN-02)
   redirect /app
```

### 3.2 Inicio de sesión / recuperación
- Login: Server Action `signInWithPassword` → cookies → `redirect(next ?? '/app')` (validando que `next` sea ruta interna).
- Recuperación: `resetPasswordForEmail` → `/auth/confirm?type=recovery` → `/reset-password` → `updateUser({ password })`.

### 3.3 Invitación de miembros (F-02)
```
Owner ─▶ action inviteMember(orgId, email, role) → fila de invitación con token aleatorio + expiración 7 días
      ─▶ correo vía API HTTP del proveedor (AP-02) con enlace SITE_URL/app/invitations/{token}
         (el enlace también se muestra para copiarlo si el correo no llega)
Invitado ─▶ login/registro con ese correo ─▶ /app/invitations/{token}
      ─▶ action acceptInvitation(token) → RPC valida correo del JWT = correo invitado, no expirada → membresía
```

## 4. Invitación pública y renderizador

### 4.1 Enlace personalizado `/i/[token]`
```
GET /i/{token}   (proxy no se ejecuta: excluido del matcher)
   Page (Server Component)
   ├─ shell estático (layout público, fuentes)
   └─ <Suspense>
        features/public-invitation/data.getByToken(token)
          ├─ validación de formato del token (zod: base64url, 24 chars)
          ├─ public-rpc → get_invitation_by_token(token)   [service_role, SECURITY DEFINER]
          │     · grupo activo + evento publicado + habilitado
          │     · devuelve: evento (config validada), plantilla, grupo {nombre, pases},
          │       nominales {id, nombre, estado}, acompañantes, datos bancarios, rsvp {abierto, fecha límite}
          └─ null → página genérica "enlace no válido" (misma respuesta para cualquier fallo)
        parseInvitationConfig(json)  → migra versión de esquema + zod
        <InvitationRenderer template theme sections context={{ kind:'group', group, rsvp }} />
   + <RegisterOpen token/> (Client): al montar → action registerOpen(token) (ADR-019)
   Cabeceras: Referrer-Policy no-referrer, X-Robots-Tag noindex
```

### 4.2 Enlace genérico `/e/[slug]`
Igual, con `get_public_invitation_by_slug(slug)`: **sin** grupo, **sin** datos bancarios; contexto `{ kind:'public', openRsvp:{enabled, maxAttendees} }`. `generateMetadata` produce OG con título del evento e imagen de portada.

### 4.3 Vista previa privada `/app/{orgId}/events/{eventId}/preview`
Lee la configuración con el cliente de sesión (RLS, cualquier estado del evento) y usa el **mismo** `InvitationRenderer` con `context={{ kind:'preview' }}` (RSVP deshabilitado, banner "Vista previa").

### 4.4 Renderizador
```
InvitationRenderer({ templateId, theme, sections, context })
  manifest = registry[templateId]                      // falla → plantilla por defecto del tipo + log
  <ThemeProvider vars={toCssVars(theme)}>              // CSS custom properties (colores, fuentes del catálogo)
    sections.filter(visible).sort(order).map(s =>      // portada siempre primero (RN-24)
       const C = manifest.sections[s.type] ?? BaseSections[s.type]
       <C data={s.data} context={context} />)
  </ThemeProvider>
```
- Componentes de sección = Server Components; islas cliente: `Countdown`, `RsvpForm`, `GalleryLightbox`.
- Las secciones ocultas no se renderizan ni se serializan (RN-25).
- `RsvpForm` recibe solo lo necesario: nominales (id, nombre, estado), pases, acompañantes, fecha límite, campos opcionales activos.
- Tipado: `SectionType` es una unión cerrada; `SectionData<T>` derivado de los esquemas zod por sección; el *registry* exige un componente por tipo (comprobación en tiempo de compilación).

### 4.5 Envío de RSVP
```
RsvpForm (Client) ─▶ action submitRsvp(token, payload)
   1. zod (forma: respuestas por nominal, acompañantes, mensaje)
   2. rate limit: check_rate_limit(hmac(ip)+token, …)
   3. public-rpc → submit_rsvp(token, payload)  (transacción: fecha límite, pases ≤ N, pertenencia, historial)
   4. ok → resumen "Confirmaste X de N pases" | RSVP_CLOSED | PASSES_EXCEEDED | RATE_LIMITED
```
RSVP abierto: `submitOpenRsvp(slug, payload)` → honeypot vacío → rate limit (IP y evento) → `submit_open_rsvp` → estado `por_revisar`.

## 5. Gestión de imágenes

```
MediaUploader (Client)
  1. Valida tipo/tamaño original (UX)
  2. createImageBitmap → canvas → WebP 1600px y 800px (calidad ~0.82)
  3. supabase(browser).storage.from('event-media')
       .upload(`org/${orgId}/event/${eventId}/${uuid}-1600.webp`)   // políticas Storage: can_edit_event
       .upload(`…/${uuid}-800.webp`)
  4. action registerImage({ eventId, uuid, width, height, alt })
        ├─ requireEventRole(eventId, editor+)
        ├─ storage list/download parcial → existe, tamaño ≤ 2 MB, firma y dimensiones WebP/JPEG (ADR-030)
        ├─ cuota: suma de bytes del evento + nuevos ≤ 60 MB; galería ≤ 20
        ├─ insert registro de imagen (rutas, dimensiones, bytes, alt)
        └─ cualquier fallo → elimina los objetos subidos → { ok:false, code }
Render: next/image con loader propio (src → variante 800/1600 según width), width/height guardados (sin CLS)
Eliminación: action deleteImage → quita referencias en secciones (RN-31) → borra registro y objetos
Huérfanos (subidos sin registrar): limpieza periódica por script/función (> 24 h)
```

## 6. Grupos, enlaces, QR y WhatsApp

- **Alta de grupo:** el token se genera por `DEFAULT` en SQL (ADR-012). Regenerar: action → RPC que asigna nuevo token (RN-43).
- **Enlace:** `absoluteUrl('/i/' + token)` con `NEXT_PUBLIC_SITE_URL`.
- **QR:** `<img src="/api/events/{eventId}/groups/{groupId}/qr">` + botón descargar. Route Handler: `requireEventRole(viewer+)` → lee token (RLS) → `QRCode.toBuffer(url, { width: 1024, margin: 4, errorCorrectionLevel: 'M' })` → `image/png`, `Cache-Control: private, no-store`.
- **WhatsApp:** `domain/whatsapp.ts` (puro): `renderTemplate(template, vars)` + `buildWaUrl(phoneE164?, text)` → `https://wa.me/{dígitos}?text={encodeURIComponent(text)}` o `https://wa.me/?text=…`. El botón (Client) abre la URL y dispara `markSent(groupId)`.

## 7. Importación y exportación CSV

```
Import (2 pasos, misma acción con modo):
  1. previewImport(eventId, file)  → tamaño ≤ 1 MB → papaparse (delimitador auto, BOM)
       → zod por fila → agrupar por nombre de grupo → validar pases ≥ nominales, límites S-14
       → devuelve { grupos, invitados, errores[{fila, mensaje}], advertencias[duplicados] }
  2. commitImport(eventId, file)   → repite validación (no se confía en la vista previa)
       → rpc import_guests(event_id, jsonb)  (transacción todo-o-nada, tokens por DEFAULT)
       → resumen
Export: GET /api/events/{eventId}/guests/export → requireEventRole(owner, editor) → CSV UTF-8 con BOM,
        escape anti-fórmulas, Content-Disposition attachment
```

## 8. Estadísticas

- `features/stats/data.getEventStats(eventId)` → RPC `event_stats(event_id)` (invocada con el JWT del usuario; la función verifica `can_read_event`) que agrega en SQL los indicadores de F-16 en una sola consulta.
- `domain/stats.ts` contiene las mismas definiciones para pruebas de consistencia (los totales del dashboard = suma de la lista; criterio de aceptación de F-16).
- Sin tiempo real (S-16): se recalcula al cargar.

## 9. Habilitación por el operador

`/operator` → `requireOperator()` → búsqueda por correo de owner o slug (RLS de operador) → action `setEventEnablement(eventId, enabled, note, validUntil?)` → si se deshabilita un evento publicado, la misma función lo pasa a `pausado` (RN-08).

## 10. Revalidación

| Mutación | Revalida |
|---|---|
| Guardar invitación / evento | `revalidatePath` de editor, vista previa y dashboard del evento. Páginas públicas: sin caché de datos (ADR-016), reflejan el cambio en la siguiente petición |
| Grupos / invitados / RSVP manual | Lista de invitados y dashboard del evento |
| RSVP público | Nada en servidor (el panel lee en cada petición) |
| Miembros | Página de miembros |
