/**
 * Typed design token contract for Silvestre — Manual de Servicio.
 * Bound to CSS custom properties in src/app/globals.css.
 */
export interface StitchTokenMap {
  bg: string;
  surface: string;
  surfaceContainer: string;
  surfaceHigh: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  borderStrong: string;
  accent: string;
  espresso: string;
  roast: string;
  olive: string;
  caramel: string;
}

export const STITCH_TOKENS: StitchTokenMap = {
  bg: "var(--stitch-bg)",
  surface: "var(--stitch-surface)",
  surfaceContainer: "var(--stitch-surface-container)",
  surfaceHigh: "var(--stitch-surface-high)",
  textPrimary: "var(--stitch-fg)",
  textSecondary: "var(--stitch-fg-muted)",
  border: "var(--stitch-border)",
  borderStrong: "var(--stitch-border-strong)",
  accent: "var(--stitch-accent)",
  espresso: "var(--stitch-espresso)",
  roast: "var(--stitch-roast)",
  olive: "var(--stitch-olive)",
  caramel: "var(--stitch-caramel)",
};
