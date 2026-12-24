# Stitch MCP Integration Slot

This directory intentionally contains **unstyled structural slots** (`ShellSlots.tsx`) and a **token contract** (`tokens.ts`).

When pulling designs from Stitch MCP in the next steps:
1. Map generated CSS custom properties into `src/app/globals.css` (`:root`).
2. Update `STITCH_TOKENS` in `src/components/stitch/tokens.ts` if token names change.
3. Replace the markup inside `ShellSlots.tsx` and wrap the existing `data-slot` regions in `src/components/ops/*.tsx` without changing repository calls or `src/lib/shift-reset.ts`.
