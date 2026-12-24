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

### Admin Passcode

- Set `ADMIN_PASSCODE` (and optionally `ADMIN_SESSION_SECRET`) in `.env.local` or deployment environment variables.
- If unset in local dev, `/api/admin/auth` falls back to `1234`. **Always override this before deploying.**

## Swapping to Supabase Later

All pages talk exclusively to `OpsRepository` (`src/lib/repositories/types.ts`) via `getOpsRepository()`:

1. Install `@supabase/supabase-js`.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Create the tables documented in `src/lib/repositories/supabase-repository.ts` (`checklist_items`, `checklist_runs`, `recipes`, `calibration_specs`).
4. Implement the methods in `SupabaseOpsRepository`.
5. Set `NEXT_PUBLIC_DATA_PROVIDER=supabase`.

No route or domain logic (`src/lib/shift-reset.ts`) needs to be rewritten.

## Installing on Android Tablets (Landscape)

1. Build and serve over HTTPS (`pnpm build && pnpm start`, or a deployed HTTPS URL). Note: Chrome requires HTTPS (or `localhost`) for service worker registration and PWA install.
2. Open the app in **Chrome on Android** in landscape orientation.
3. Tap the **⋮ menu** → **Add to Home screen** / **Install app**.
4. Launch from the home screen icon. The manifest (`src/app/manifest.ts`) hints `orientation: "landscape"` and `display: "standalone"`.
5. Replace the placeholder neutral PNGs in `public/icons/` (`icon-192.png`, `icon-512.png`) with final brand icons before rollout.

## Service Worker Scope

`public/sw.js` provides lightweight shell caching only (static assets + core routes fallback). There is no offline mutation sync queue in V1.
# matias-webapp
