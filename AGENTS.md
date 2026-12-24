# AGENTS.md — Silvestre Café Ops PWA

## Context & Goal
Tablet-first operations PWA ("Silvestre") built for **2 Android tablets in landscape mode** (`16:10` / `4:3`). Used by café and kitchen staff for daily opening/closing checklists, barista/kitchen manuals, recipes, and espresso calibration.
V1 budget is lean—keep code modular, simple, and avoid over-engineering.

## Tech Stack
- **Framework**: Next.js (App Router) + TypeScript (strict)
- **Styling**: Tailwind CSS + CSS design tokens (incoming from Stitch MCP)
- **Package Manager**: `pnpm`
- **PWA**: `manifest.webmanifest` (landscape hint, standalone display) + lightweight service worker for shell caching (no heavy offline sync engine in V1)
- **Data Layer**: Repository/service interface with local JSON/seed fallback first, designed to swap to Supabase with zero UI rewrites.

## UI & Stitch MCP Workflow
- **Do NOT invent final visual designs or styling** before the Stitch MCP design system and screen layouts are imported.
- Build unstyled/structural route shells wired to real types, state, and reset logic first.
- Keep a clean adapter/token boundary so incoming Stitch components and CSS variables plug in directly.
- All UI targets must be touch-friendly (`min-height: 48px`) and readable at arm's length.
- All user-facing copy is in **Spanish**.

## Core Routes & Domain
- `/` — Home hub (4 main modules: *Apertura*, *Cierre*, *Manual de barista*, *Cocina*; persistent slim top bar with brand, section title, and back/home action)
- `/checklist/[shift]` (`apertura` | `cierre`) — Station toggle (`Barra` / `Cocina`), `Nombre del responsable` input, checklist items, finalize button, automatic daily reset keyed by local `YYYY-MM-DD` + `shift`
- `/manual/cocina` — 2x2 category hub (*Recetas y emplatado*, *Mise en place*, *Elaboraciones*, *Limpieza y procedimientos*)
- `/recetas/[slug]` — Split tablet view (media slot, ingredients/measures table, numbered steps, status note)
- `/calibracion` — Espresso calibration reference (4 KPI cards: dose, yield, time, temp + ratio + 4-step workflow strip)
- `/admin` — Minimal PIN/passcode-gated CRUD (edit checklists, recipes/manuals, calibration values, and trigger manual daily reset)

## Architecture Rules
- Strict TypeScript types in `src/types/ops.ts`.
- Seed/mock data in `src/data/seed.ts`.
- Shift/date reset helper in `src/lib/shift-reset.ts` (must use local date, never UTC, to avoid service rollover bugs).
- Keep data access behind a repository/service layer (`src/lib/repository.ts` or similar) so UI components never read seed data directly.
- No multi-role enterprise auth, no audit logs, no photo upload pipelines in V1.

## Commands
- `pnpm dev` — start local dev server
- `pnpm build` — production build
- `pnpm lint` — run linter
- `pnpm typecheck` — run TypeScript check (if configured)

## Out of Scope for V1 (Do Not Build)
- Native Android APK wrapper
- Multi-user authentication / RBAC
- Photo uploads or historical shift analytics/reporting
- Heavy offline sync queue / outbox
