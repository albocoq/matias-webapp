# Mati Café Ops PWA (V1 Foundation)

Tablet-first café operations PWA built with Next.js (App Router), TypeScript, and Tailwind CSS for two Android tablets in landscape mode.

> **Status:** Structural V1 foundation only — intentionally unstyled and ready for Stitch MCP design tokens/components (`src/components/stitch/`).

## Routes

- `/` — Home hub (`Apertura`, `Cierre`, `Manual de barista`, `Cocina`)
- `/checklist/[shift]` — `apertura` | `cierre` with `Barra`/`Cocina` toggle, `Nombre del responsable`, finalize action, and automatic daily reset keyed by local date + shift
- `/manual/cocina` — Category hub (`Recetas y emplatado`, `Mise en place`, `Elaboraciones`, `Limpieza y procedimientos`)
- `/recetas/[slug]` — Recipe/prep detail view (media slot, ingredients/measures, numbered steps, status note)
- `/calibracion` — Espresso calibration spec (4 metrics, ratio, workflow steps)
- `/admin` — Passcode-gated CRUD (checklists, recipes/manuals, espresso calibration) + manual daily reset

## Local Run

```bash
pnpm install
cp .env.example .env.local # optional; defaults work locally
pnpm dev
```

Verification commands:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

### Access Protection & Environment Variables

Configure these environment variables in `.env.local` (or in your hosting platform before deploying):

- `STAFF_ACCESS_PIN` — shared PIN to unlock the main PWA (`/`, `/checklist/*`, `/manual/*`, `/recetas/*`, `/calibracion`) on the café's tablets.
- `ADMIN_ACCESS_PIN` — separate PIN to unlock `/admin` (and `/api/admin/*` routes).
- `AUTH_COOKIE_SECRET` — long random secret used to sign/verify the `HttpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies. Generate one with:

```bash
openssl rand -hex 32
```

All three variables are required; authentication fails closed if any are missing.

**Unlocking the 2 Android tablets:**
1. Open the deployed HTTPS URL (or install the PWA) on each tablet in landscape mode.
2. You will be redirected to `/login` (*"Ingresá el código del local"*).
3. Enter `STAFF_ACCESS_PIN` once per tablet using the numeric keypad. The signed session cookie lasts **180 days**, so staff will not need to re-enter it daily.
4. When a manager taps **Admin** (or visits `/admin`), they enter `ADMIN_ACCESS_PIN` on `/login?mode=admin`. Tap **Bloquear PIN** in `/admin` when finished to clear only the admin session cookie (or `POST /api/auth/logout` with `{ "scope": "all" | "staff" | "admin" }`). To revoke access on all tablets immediately, rotate `AUTH_COOKIE_SECRET`.

## Supabase setup

The existing PIN sessions authorize server-side RPC calls. Database tables are
private, with RLS enabled, and only the server credential can execute the RPCs.
Staff can read the catalog and save station progress. Admin can change the
catalog, staff and daily resets.

1. Execute all pending files in `supabase/migrations/` in filename order in the Supabase SQL Editor.
2. Configure the server environment or ignored `.env.local`:

   ```dotenv
   NEXT_PUBLIC_DATA_PROVIDER=supabase
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   CAFE_TIME_ZONE=Europe/Madrid
   ```

   The existing `NEXT_PUBLIC_SUPABASE_URL` is also accepted. Use a secret key
   from Project Settings → API Keys. Keep it server-only and retain the PIN variables.
3. Restart the dev server or rebuild the production deployment. Both tablets
   must use the same deployment. The service date is calculated on the server
   using `CAFE_TIME_ZONE`.
4. Sign in as admin and add staff names under Equipo. The seed contains no team
   members. Existing tablet-local edits are not automatically imported.

Local mode remains available using `NEXT_PUBLIC_DATA_PROVIDER=local`.
Supabase mode requires network access. Visible staff screens refresh every five
seconds and on focus or reconnection. The checklist reads tasks, staff and
progress in one transaction. Edits to different stations can succeed independently.
If two tablets edit the same station from the same revision, the second write
is rejected and the checklist reloads with a message prompting the user to retry.
Manual resets and catalog changes invalidate stale station revisions. At midnight
in the café time zone, each shift opens a fresh run and old-day writes are rejected.
Concurrent administration edits are serialized; edits to the same catalog record
use the last committed version. The calibration administration form keeps its
draft until saved or reopened.

Validate these scenarios on a disposable migrated PostgreSQL database with
`psql -v ON_ERROR_STOP=1 -f supabase/tests/tablet_sync.sql`. The assertions
simulate two tablets reading the same revision, check independent writes and
conflicts, finalization, catalog changes, manual reset and date rollover. They
roll back the fixtures.

## Installing on Android Tablets (Landscape)

1. Build with `pnpm build` and deploy over HTTPS (or use `pnpm start` on localhost for testing). Note: Chrome requires HTTPS (or `localhost`) for service worker registration and PWA install.
2. Open the app in **Chrome on Android** in landscape orientation.
3. Tap **Instalar Silvestre** when Chrome offers installation, or use the **⋮ menu** → **Add to Home screen** / **Install app**.
4. Launch from the home screen icon. The manifest (`src/app/manifest.ts`) hints `orientation: "landscape"` and `display: "standalone"`.
5. Replace the placeholder neutral PNGs in `public/icons/` (`icon-192.png`, `icon-512.png`) with final brand icons before rollout.

## Service Worker Scope

`public/sw.js` provides lightweight shell caching only (static assets + a public offline recovery screen). Authenticated pages and API responses always require the network. The current screen can show its last loaded data, with connection errors and automatic refresh on reconnection. There is no offline mutation sync queue in V1.

Tablet acceptance checks: install on each device, open in landscape, enter the staff PIN, close and reopen from the launcher, and confirm the same-day checklist progress is restored. In airplane mode, verify the connection warning and the offline recovery screen on reload. Reconnect and verify progress is restored. Check that the admin lock clears admin access while preserving staff access.
# matias-webapp
