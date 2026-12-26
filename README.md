# Silvestre Café Ops PWA (V1)

Tablet-first café operations PWA built with Next.js (App Router), TypeScript, and Tailwind CSS for two Android tablets in landscape mode.

The application includes shared opening and closing checklists, kitchen and barista manuals, recipes, espresso calibration, team management, administration and PIN-based access. Supabase provides shared operational data and synchronized checklist progress across both tablets. The PWA supports installation and offline recovery.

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
cp .env.example .env.local # configure your own development PINs and secret
pnpm dev
```

Use Node.js 22.22.3 and pnpm 9.15.0 (see .nvmrc and package.json).
The supported production build is `pnpm build` (Turbopack). If the hosting build environment restricts its worker processes, use `pnpm build:webpack`. Both were verified with the pinned runtime.
Production builds require `NEXT_PUBLIC_DATA_PROVIDER=supabase`.

Verification commands:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

### Access Protection & Environment Variables

Configure these environment variables in `.env.local` (or in your hosting platform before deploying):

- `STAFF_ACCESS_PIN` — random numeric PIN (6–12 digits in production) to unlock the main PWA (`/`, `/checklist/*`, `/manual/*`, `/recetas/*`, `/calibracion`) on the café's tablets.
- `ADMIN_ACCESS_PIN` — distinct random numeric PIN (8–12 digits in production) to unlock `/admin` (and `/api/admin/*` routes).
- `AUTH_COOKIE_SECRET` — long random secret used to sign/verify the `HttpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies. Generate one with:

```bash
openssl rand -hex 32
```

Production requires exactly 64 hexadecimal characters generated from 32 random bytes, with at least eight distinct characters (case-insensitive). Both PINs must contain only ASCII digits, differ from one another, and satisfy their respective length rules. Both PINs and the signing secret must be valid even to open the staff login page. The owner must configure credentials manually.

- `APP_ORIGIN` — exact public HTTPS origin, e.g. `https://cafe.example`, with no non-root path, query, fragment or embedded credentials. A trailing slash is accepted.
- `TRUSTED_CLIENT_IP_HEADER` — name of a single-IP header that the trusted hosting ingress **overwrites** from the actual connection source on every request. Block direct access to the application server and verify that visitors cannot supply or override that header. Do not select an arbitrary client-controlled forwarding header. The header name may contain only letters, digits and hyphens. The request must contain a single valid IP address. The appropriate name depends on the hosting platform.

Runtime requests fail closed when production configuration is incomplete. For development on a LAN or behind a proxy, set APP_ORIGIN to the actual browser origin (HTTP is allowed in development).

### Vercel production configuration and diagnostics

In Project Settings → Environment Variables, select Production and configure:

| Variable | Required setting |
| --- | --- |
| `NEXT_PUBLIC_DATA_PROVIDER` | Exactly `supabase` |
| `SUPABASE_URL` | Project HTTPS URL without embedded credentials |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional fallback, public project URL only |
| `SUPABASE_SECRET_KEY` | Non-blank, valid server secret key |
| `STAFF_ACCESS_PIN` | 6–12 ASCII digits |
| `ADMIN_ACCESS_PIN` | 8–12 ASCII digits, distinct from the staff PIN |
| `AUTH_COOKIE_SECRET` | 64 hexadecimal characters, at least eight distinct case-insensitive characters |
| `APP_ORIGIN` | Exact public HTTPS origin, e.g. `https://cafe.example` |
| `TRUSTED_CLIENT_IP_HEADER` | `x-vercel-forwarded-for` for a verified standard Vercel ingress ([request headers](https://vercel.com/docs/headers/request-headers)) |

Enable Vercel's automatic system environment variables so the build can detect `VERCEL=1` and `VERCEL_ENV=production`. Those builds validate all static settings before compilation. Other production builds require the public data provider at build time and may supply server-only settings at runtime. Runtime validation always applies in Next.js production mode. Key validity, database availability, actual browser origin and trusted ingress behavior are checked during requests. No database connection is needed to validate configuration at build time.

After changing environment variables, create a new Production deployment and confirm that the production domain points to it. Next.js can inline `NEXT_PUBLIC_` values during the build, and Vercel retains the original environment of existing deployments.

For a failed build, open the Vercel project → Deployments → failed deployment → Build Logs and search for `CONFIG_INVALID`. For a runtime failure, open the production URL to reproduce it, then open the project → Logs (runtime logs), select the production deployment, and search for `production_configuration_invalid` or `CONFIG_INVALID`. Each diagnostic includes a source, variable names, stable issue codes and explanations. Repeated identical diagnostics are limited to once per minute per server instance and source. Logs contain no configuration values or request credentials.

Public error responses include a generic Spanish message and a stable code. `CONFIG_INVALID` (503) denotes invalid configuration, `TRUSTED_INGRESS_INVALID` (503) denotes a missing or invalid single-IP request header, `DATABASE_UNAVAILABLE` (502/503) denotes a database or rate-limiter failure, `AUTH_REQUIRED` / `AUTH_INVALID` (401) denote session or PIN failures, and `AUTH_SERVICE_UNAVAILABLE` (503) denotes an authentication service failure. Search for `trusted_ingress_invalid` in runtime logs if the configured IP header fails during login.

Each source and PIN role permits five failed attempts in a 15-minute window.
The fifth failure blocks that source and role for 15 minutes (HTTP 429 with
`Retry-After`). Other sources and existing sessions continue to work. Sources
are derived from trusted client IPs, grouping IPv6 addresses by /64. Tablets
sharing an internet connection can share a limit. The database counter is
atomic across server instances. Production has no local limiter fallback.
Local development uses an in-memory counter when the local provider is selected.
Apply both PIN migrations before switching to this release. The source limiter
migration revokes execution of the old role-wide RPC, so coordinate migration
and application deployment together. Periodically review expired source-counter
rows and hosting-level abuse controls.

**Unlocking the 2 Android tablets:**
1. Open the deployed HTTPS URL (or install the PWA) on each tablet in landscape mode.
2. You will be redirected to `/login` (*"Ingresá el código del local"*).
3. Enter `STAFF_ACCESS_PIN` once per tablet using the numeric keypad. The signed session cookie lasts **180 days**, so staff will not need to re-enter it daily.
4. When a manager taps **Admin** (or visits `/admin`), they enter `ADMIN_ACCESS_PIN` on `/login?mode=admin`. The administrator session expires after **30 minutes**. Tap **Bloquear PIN** in `/admin` when finished to clear only the admin session cookie (or `POST /api/auth/logout` with `{ "scope": "all" | "staff" | "admin" }`). For emergency revocation, rotate `AUTH_COOKIE_SECRET` on every server instance and restart/redeploy all instances. Both roles must then sign in again. Logout clears the local cookie; previously copied tokens remain usable until expiry or secret rotation.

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
   ```

   `NEXT_PUBLIC_SUPABASE_URL` is accepted only when `SUPABASE_URL` is unset or empty. A non-empty `SUPABASE_URL` takes precedence even if invalid. Both URL settings must use HTTPS when selected in production, without embedded credentials. Use a secret key
   from Project Settings → API Keys. Keep it server-only and retain the PIN variables.
3. Restart the dev server or rebuild the production deployment. Both tablets
   must use the same deployment. The service date is calculated on the server
   using the fixed Europe/Madrid timezone.
4. Sign in as admin and customize the example team member, checklist tasks,
   recipe cards and espresso calibration. Existing tablet-local edits are not
   automatically imported.

Local development mode remains available using `NEXT_PUBLIC_DATA_PROVIDER=local`.
Supabase mode requires network access. Visible staff screens refresh every five
seconds and on focus or reconnection. The checklist reads tasks, staff and
progress in one transaction. Edits to different stations can succeed independently.
Home refreshes use one `getHomeSummary` staff RPC. Apply
`20261226000300_home_summary.sql` before deploying any application version that
uses it. The migration preserves all prior staff RPC actions, so the existing
application can continue running during the database upgrade. Verify the deployed
dispatcher definition with the read-only query below before releasing the client:

```sql
select pg_get_functiondef('public.silvestre_staff(text,jsonb,date)'::regprocedure);
```

The definition must include `when 'getHomeSummary' then`. The preceding
dispatcher returns SQLSTATE `PT400` for that action, which the API forwards as
HTTP 400. If the migration is pending, apply that file once in filename order.

If two tablets edit the same station from the same revision, the second write
is rejected and the checklist reloads with a message prompting the user to retry.
Manual resets and catalog changes invalidate stale station revisions. At midnight
in the café time zone, each shift opens a fresh run and old-day writes are rejected.
Concurrent administration edits are serialized. Existing task edits/deletes compare
the original task document; existing recipe edits/deletes and calibration edits
compare their original update timestamp. A conflict requires reopening the editor
with current data. New tasks and recipes have separate creation IDs, so a retry
of a successful creation whose response was lost cannot create a duplicate while
that record exists. Catalog identifiers must be canonical ASCII tokens (letters, digits,
hyphens, underscores, periods and colons, beginning with a letter or digit and
limited to 128 characters). Creation inserts a new row; updates require the existing
identifier and conflict metadata. Existing catalog identifiers are checked by the
corrective migration without rewriting them.

### Operational integrity rules

- A station can be finalized only with an active employee, at least one task,
  and every required task checked. Its employee and marks become read-only.
  Use **Reabrir checklist** (with confirmation) as a separate step before changes.
- Renaming or deleting an employee preserves completed station and history names.
  An unfinished or reopened station with an inactive employee must select a
  current employee before finalization.
- Changing a currently required task's title or notes, or making a formerly
  optional task required, clears its check and reopens its affected station.
  Reordering alone preserves completion. Deleting a task or relaxing its
  requirement can preserve finalization if the remaining requirements are satisfied.
  Moving a task removes its old mark; new mandatory tasks require completion.
- The other station's progress is preserved. Before editing a catalog for a new
  service day, an older affected run is archived with its original task titles.
  History entries remain immutable through these operations.
- Operational clocks, service dates and history months use Europe/Madrid,
  including summer and winter offsets.
- API request bodies are limited to 128 KiB for operations and 1 KiB for PIN
  and logout requests. PINs are 4–12 numeric digits at the request boundary,
  with the stricter production credential requirements above. Catalog fields
  have bounded lengths and recipe slugs must be safe single URL segments.

### History

History is loaded in pages of 200 records, with a maximum 32-day interval.
The month view freezes the upper timestamp when opened or refreshed, and
filters apply to the currently loaded pages. Load more activity to search older
records. Proposed retention policy: retain 12 months online; review with the owner
periodically, export any needed historical records, and remove older records
only with explicit owner approval. No automatic deletion is configured.

Apply the operational integrity migration together with its matching application
release. Older admin clients lack the new conflict metadata and their catalog edits will
be rejected. Reload both tablets after deployment.

Validate these scenarios on a disposable migrated PostgreSQL database with
`psql -v ON_ERROR_STOP=1 -f supabase/tests/tablet_sync.sql`. The assertions
simulate two tablets reading the same revision, check independent writes and
conflicts, finalization, catalog changes, manual reset and date rollover. They
roll back the fixtures. The `supabase/tests/operational_integrity.sql` suite covers
reopening, employee and task changes, stale CRUD, history preservation and paging. The `supabase/tests/catalog_identifier_integrity.sql`
suite checks malformed identifiers, insert-only creation, stale updates and preservation
of finalized tasks. For two simultaneous PostgreSQL connections, use
`bash supabase/tests/concurrent_creation.sh` against an already migrated disposable
database named `silvestre_test` (or `silvestre_test_*`) with `PGHOST` set to its local
Unix socket directory. This concurrency test commits fixtures, so use a disposable
database only.

Run `pnpm build` followed by `pnpm test:integration` to exercise the production
HTTP API against disposable Docker PostgreSQL and PostgREST instances. The test
uses fixture PINs, reproduces the previous dispatcher rejection, applies the
remaining migrations, checks Home refreshes and authorization, and runs all SQL
integration tests plus the concurrent creation test. Docker and OpenSSL are
required. The test uses only local services and cleans up its containers.

The corrective migration `20261226000100_catalog_identifier_integrity.sql` follows
`20261225000500_operational_integrity.sql`. It validates existing identifiers,
adds database constraints, preserves create/update separation in the database
functions and fixes their helper search paths. It makes no historical data rewrites.
If an older import has noncanonical identifiers, review them before applying the
migration. The migration rejects such records instead of silently normalizing IDs.

## Installing on Android Tablets (Landscape)

1. Build with `pnpm build` and deploy over HTTPS (or use `pnpm start` on localhost for testing). Note: Chrome requires HTTPS (or `localhost`) for service worker registration and PWA install.
2. Open the app in **Chrome on Android** in landscape orientation.
3. Tap **Instalar Silvestre** when Chrome offers installation, or use the **⋮ menu** → **Add to Home screen** / **Install app**.
4. Launch from the home screen icon. The manifest (`src/app/manifest.ts`) hints `orientation: "landscape"` and `display: "standalone"`.
5. Replace the placeholder neutral PNGs in `public/icons/` (`icon-192.png`, `icon-512.png`) with final brand icons before rollout.

## Service Worker Scope

`public/sw.js` caches the public offline recovery screen only. It deletes obsolete Silvestre caches on activation. Static files use standard HTTP caching, with unversioned images and icons revalidated. Authenticated pages and API responses always require the network. The current screen can show its last loaded data, with connection errors and automatic refresh on reconnection. There is no offline mutation sync queue in V1.

Tablet acceptance checks: install on each device, open in landscape, enter the staff PIN, close and reopen from the launcher, and confirm the same-day checklist progress is restored. In airplane mode, verify the connection warning and the offline recovery screen on reload. Reconnect and verify progress is restored. Check that the admin lock clears admin access while preserving staff access.
# matias-webapp
