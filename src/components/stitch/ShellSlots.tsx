import Link from "next/link";
import type { ReactNode } from "react";
import {
  AdminShieldIcon,
  ArrowBackIcon,
  ArrowForwardIcon,
  InfoIcon,
  SilvestreMark,
} from "@/components/stitch/Icons";
import type { HomeModule, RecipeMedia } from "@/types/ops";

/**
 * Silvestre — Manual de Servicio structural UI slots.
 * Styled strictly with the Stitch MCP design tokens in src/app/globals.css.
 */

export interface AppTopBarSlotProps {
  title: string;
  backHref?: string;
  backLabel?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  showAdminLink?: boolean;
}

export function AppTopBarSlot({
  title,
  backHref,
  backLabel = "Inicio",
  meta,
  actions,
  showAdminLink = false,
}: AppTopBarSlotProps) {
  return (
    <header
      data-slot="app-top-bar"
      className="relative z-20 bg-espresso text-on-primary border-b border-on-primary/10 px-6 md:px-8 py-2.5 min-h-[68px] flex items-center shadow-[0_6px_24px_-12px_rgba(26,24,22,0.55)]"
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(88,55,51,0.22) 0%, rgba(26,24,22,0) 100%)",
      }}
    >
      <nav
        aria-label="Navegación superior"
        className="w-full max-w-[1320px] mx-auto flex items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-caramel rounded-full"
          >
            <span className="w-9 h-9 rounded-full border border-caramel/40 bg-roast/40 text-caramel flex items-center justify-center shrink-0 transition-colors duration-state-change ease-state-change group-hover:border-caramel group-hover:bg-caramel/15">
              <SilvestreMark className="w-[18px] h-[18px]" />
            </span>
            <span className="font-headline font-semibold text-[1.75rem] leading-none tracking-[-0.02em] text-on-primary transition-colors duration-state-change ease-state-change group-hover:text-caramel">
              Silvestre
            </span>
          </Link>
          <span
            className="h-4 w-px bg-on-primary/20 shrink-0 mx-0.5"
            aria-hidden="true"
          />
          <span className="font-body text-label-sm uppercase tracking-[0.2em] text-on-primary/70 truncate">
            {title}
          </span>
        </div>

        <div
          data-slot="top-bar-actions"
          className="flex items-center gap-3 shrink-0"
        >
          {meta ? (
            <div
              data-slot="top-bar-meta"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-on-primary/[0.06] border border-on-primary/12 backdrop-blur-sm font-body text-label-sm text-on-primary/85"
            >
              {meta}
            </div>
          ) : null}
          {actions}
          {showAdminLink ? (
            <Link
              href="/admin"
              className="group inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-full bg-on-primary/[0.08] text-on-primary font-body text-label-lg border border-on-primary/18 transition-all duration-state-change ease-state-change hover:bg-tertiary hover:border-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caramel"
            >
              <AdminShieldIcon className="w-[18px] h-[18px] text-caramel transition-colors duration-state-change ease-state-change group-hover:text-on-tertiary" />
              <span>Admin</span>
            </Link>
          ) : null}
          {backHref ? (
            <Link
              href={backHref}
              className="group inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-full bg-tertiary text-on-tertiary font-body text-label-lg border border-on-primary/15 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.45)] transition-all duration-state-change ease-state-change hover:bg-caramel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caramel active:scale-[0.98]"
            >
              <ArrowBackIcon className="w-[18px] h-[18px] transition-transform duration-state-change ease-state-change group-hover:-translate-x-0.5" />
              <span>{backLabel}</span>
            </Link>
          ) : null}
        </div>
      </nav>
    </header>
  );
}

export interface ModuleCardSlotProps {
  module: HomeModule;
}

export function ModuleCardSlot({ module }: ModuleCardSlotProps) {
  return (
    <article
      data-slot="home-module-card"
      data-module-id={module.id}
      className="rounded-lg border border-outline-variant bg-surface-low transition-colors duration-state-change ease-state-change hover:border-tertiary"
    >
      <Link
        href={module.href}
        className="flex items-center justify-between gap-4 p-6 min-h-[120px]"
      >
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            {module.title}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            {module.description}
          </p>
        </div>
        <span className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant text-on-surface flex items-center justify-center shrink-0">
          <ArrowForwardIcon className="w-5 h-5" />
        </span>
      </Link>
    </article>
  );
}

export interface MediaSlotProps {
  media: RecipeMedia;
  badge?: string;
  referenceLabel?: string;
  fallbackImageUrl?: string;
}

export function MediaSlot({
  media,
  badge,
  referenceLabel = "Referencia visual",
  fallbackImageUrl,
}: MediaSlotProps) {
  const src = media.url || fallbackImageUrl || null;

  return (
    <figure
      data-slot="recipe-media-slot"
      className="silvestre-card-light rounded-[18px] border border-outline-variant/90 p-3 flex flex-col gap-3 h-full"
    >
      <div className="relative flex-1 rounded-[12px] overflow-hidden min-h-[300px] bg-espresso">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={media.alt}
            className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
          />
        ) : (
          <div
            role="img"
            aria-label={media.alt}
            data-empty-media="true"
            className="w-full h-full flex items-center justify-center p-6 text-center text-on-primary/70 font-body text-body-md bg-roast/60"
          >
            <span>{media.alt}</span>
          </div>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#120f0d]/55 via-transparent to-[#1a1816]/12 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 ring-1 ring-inset ring-on-primary/15 rounded-[12px] pointer-events-none"
          aria-hidden="true"
        />
        {badge ? (
          <span className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-espresso/75 backdrop-blur-md border border-on-primary/18 text-on-primary font-mono text-[0.7rem] uppercase tracking-[0.14em]">
            <span
              className="w-1.5 h-1.5 rounded-full bg-caramel"
              aria-hidden="true"
            />
            {badge}
          </span>
        ) : null}
      </div>
      {media.caption ? (
        <figcaption className="rounded-[12px] bg-surface/90 px-4 py-3 border border-outline-variant/70 flex items-center justify-between gap-3">
          <span className="font-body text-title-md text-on-surface truncate">
            {media.caption}
          </span>
          <span className="font-mono text-[0.68rem] uppercase tracking-[0.12em] text-tertiary shrink-0">
            {referenceLabel}
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}

export interface StatusNoteSlotProps {
  label: string;
  body: string;
  updatedAt?: string;
}

export function StatusNoteSlot({ label, body, updatedAt }: StatusNoteSlotProps) {
  const formattedDate = updatedAt
    ? new Date(updatedAt).toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "2-digit",
      })
    : null;

  return (
    <aside
      data-slot="status-note"
      className="rounded-[14px] border border-tertiary/20 border-l-[3px] border-l-tertiary bg-gradient-to-r from-tertiary-container/95 to-surface-low px-5 py-3.5 shadow-[0_6px_20px_-14px_rgba(88,55,51,0.28)] flex items-center justify-between gap-4 text-on-tertiary-container"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-8 h-8 rounded-full bg-tertiary/12 text-tertiary flex items-center justify-center shrink-0 mt-0.5">
          <InfoIcon className="w-[18px] h-[18px]" />
        </span>
        <p className="font-body text-body-md leading-relaxed pt-0.5">
          <strong className="font-semibold text-on-surface">{label}:</strong>{" "}
          <span className="text-on-tertiary-container/95">{body}</span>
        </p>
      </div>
      {formattedDate ? (
        <small className="px-2.5 py-1 rounded-full bg-surface-low/85 border border-outline-variant/80 font-mono text-[0.7rem] text-on-surface-variant shrink-0 tabular-nums">
          {formattedDate}
        </small>
      ) : null}
    </aside>
  );
}
