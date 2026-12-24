"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowForwardIcon,
  CheckIcon,
  MoonIcon,
  SunIcon,
} from "@/components/stitch/Icons";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { KITCHEN_CATEGORIES } from "@/data/seed";
import { getOpsRepository } from "@/lib/repositories";
import type {
  ChecklistItem,
  ChecklistRun,
  EspressoCalibrationSpec,
  ShiftType,
  Station,
} from "@/types/ops";

interface StationProgress {
  done: number;
  total: number;
  finalized: boolean;
}

interface ShiftProgress {
  done: number;
  total: number;
  percent: number;
  nextTitle: string | null;
  stations: Record<Station, StationProgress>;
}

function computeShiftProgress(
  items: ChecklistItem[],
  run: ChecklistRun,
  shift: ShiftType,
): ShiftProgress {
  const shiftItems = items.filter((item) => item.shift === shift);
  const checkedBarra = new Set(run.stations.barra.checkedItemIds);
  const checkedCocina = new Set(run.stations.cocina.checkedItemIds);

  let done = 0;
  let barraDone = 0;
  let barraTotal = 0;
  let cocinaDone = 0;
  let cocinaTotal = 0;
  let nextTitle: string | null = null;

  for (const item of shiftItems) {
    const isBarra = item.station === "barra";
    const isDone = isBarra
      ? checkedBarra.has(item.id)
      : checkedCocina.has(item.id);

    if (isBarra) {
      barraTotal += 1;
      if (isDone) barraDone += 1;
    } else {
      cocinaTotal += 1;
      if (isDone) cocinaDone += 1;
    }

    if (isDone) {
      done += 1;
    } else if (!nextTitle) {
      nextTitle = item.title;
    }
  }

  const total = shiftItems.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return {
    done,
    total,
    percent,
    nextTitle,
    stations: {
      barra: {
        done: barraDone,
        total: barraTotal,
        finalized: Boolean(run.stations.barra.finalizedAt),
      },
      cocina: {
        done: cocinaDone,
        total: cocinaTotal,
        finalized: Boolean(run.stations.cocina.finalizedAt),
      },
    },
  };
}

function formatEditorialDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatClock(date: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 13) return "Buenos días";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function getActiveShift(date: Date): ShiftType {
  // Apertura through early afternoon, Cierre from 15:00 onward
  return date.getHours() < 15 ? "apertura" : "cierre";
}

const KITCHEN_SHORT_LABELS = [
  "Recetas",
  "Mise en place",
  "Elaboraciones",
  "Limpieza",
] as const;

export function HomeHubClient() {
  const repo = useMemo(() => getOpsRepository(), []);
  const [apertura, setApertura] = useState<ShiftProgress | null>(null);
  const [cierre, setCierre] = useState<ShiftProgress | null>(null);
  const [calibration, setCalibration] =
    useState<EspressoCalibrationSpec | null>(null);
  const [recipeCount, setRecipeCount] = useState<number | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const [items, apRes, ciRes, spec, recipes] = await Promise.all([
        repo.listChecklistItems(),
        repo.getChecklistRun("apertura"),
        repo.getChecklistRun("cierre"),
        repo.getCalibrationSpec(),
        repo.listRecipes(),
      ]);
      setApertura(computeShiftProgress(items, apRes.run, "apertura"));
      setCierre(computeShiftProgress(items, ciRes.run, "cierre"));
      setCalibration(spec);
      setRecipeCount(recipes.length);
    } catch {
      // Keep Hub navigable even if localStorage read fails.
    }
  }, [repo]);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void loadSummary();
    const handleFocus = () => {
      setNow(new Date());
      void loadSummary();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadSummary]);

  const activeShift = now ? getActiveShift(now) : null;
  const greeting = now ? getGreeting(now) : "Bienvenido";
  const formattedDate = now ? formatEditorialDate(now) : "Turno diario";
  const clockLabel = now ? formatClock(now) : null;

  const doseMetric = calibration?.metrics.find((m) => m.key === "dose");
  const yieldMetric = calibration?.metrics.find((m) => m.key === "yield");
  const timeMetric = calibration?.metrics.find((m) => m.key === "time");
  const tempMetric = calibration?.metrics.find((m) => m.key === "temperature");

  const calibrationSpecs = [
    doseMetric ? `${doseMetric.target}${doseMetric.unit}` : null,
    yieldMetric ? `${yieldMetric.target}${yieldMetric.unit}` : null,
    timeMetric ? `${timeMetric.target}${timeMetric.unit}` : null,
    tempMetric ? `${tempMetric.target}${tempMetric.unit}` : null,
  ].filter(Boolean) as string[];

  const kitchenChipLabel =
    recipeCount !== null
      ? `${recipeCount} ${recipeCount === 1 ? "ficha" : "fichas"} · ${KITCHEN_CATEGORIES.length} áreas`
      : `${KITCHEN_CATEGORIES.length} categorías`;

  return (
    <div className="min-h-screen flex flex-col silvestre-canvas">
      <AppTopBarSlot
        title="Manual de servicio"
        showAdminLink
        meta={
          <>
            <span
              className="w-2 h-2 rounded-full bg-caramel shadow-[0_0_8px_rgba(166,123,86,0.7)]"
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {clockLabel ? `${clockLabel} · Barra y cocina` : "Barra y cocina"}
            </span>
          </>
        }
      />

      <main
        data-route="home"
        className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 pt-5 pb-6 flex flex-col gap-5"
      >
        {/* Slim Editorial Masthead */}
        <header className="silvestre-enter flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-outline-variant/80">
          <div className="flex items-baseline gap-3.5 min-w-0">
            <h1 className="font-headline italic font-medium text-[1.85rem] md:text-[2.15rem] leading-none tracking-[-0.02em] text-on-surface">
              {greeting}
            </h1>
            <span
              className="hidden sm:inline-block w-1 h-1 rounded-full bg-caramel mb-1.5"
              aria-hidden="true"
            />
            <p className="font-body text-body-md md:text-title-md text-on-surface-variant font-medium truncate">
              {formattedDate}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface-low/85 border border-outline-variant font-body text-label-sm uppercase tracking-[0.14em] text-on-surface-variant">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeShift === "cierre" ? "bg-roast" : "bg-tertiary"
                }`}
                aria-hidden="true"
              />
              {activeShift === "cierre"
                ? "Servicio de tarde"
                : activeShift === "apertura"
                  ? "Servicio de mañana"
                  : "Servicio diario"}
            </span>
          </div>
        </header>

        {/* Main 2×2 Editorial Tablet Grid */}
        <div className="flex-1 grid grid-cols-12 gap-5 md:gap-6 items-stretch min-h-0">
          {/* Left Column: Operational Shift Cards (Apertura & Cierre) */}
          <section
            aria-label="Checklists de turno"
            className="col-span-12 md:col-span-5 grid grid-rows-2 gap-5 md:gap-6"
          >
            {/* Module 1: Apertura (Warm Parchment Edition) */}
            <Link
              href="/checklist/apertura"
              data-slot="home-module-card"
              data-module-id="apertura"
              style={{ animationDelay: "60ms" }}
              className="silvestre-enter silvestre-card-light group relative rounded-[18px] border border-outline-variant/90 p-6 flex flex-col justify-between overflow-hidden transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-tertiary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-0 active:scale-[0.99]"
            >
              {/* Soft warm ambient accent in corner */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-caramel/[0.10] blur-2xl transition-opacity duration-300 group-hover:opacity-100 opacity-75"
              />

              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-12 h-12 rounded-full bg-tertiary-container/90 text-on-tertiary-container border border-tertiary/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
                    <SunIcon className="w-[22px] h-[22px]" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[0.7rem] tracking-[0.14em] uppercase text-tertiary">
                        01 · Mañana
                      </span>
                      {activeShift === "apertura" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary/12 text-tertiary font-body text-[0.65rem] font-semibold uppercase tracking-[0.1em]">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-tertiary"
                            aria-hidden="true"
                          />
                          Activo
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-label-lg text-on-surface tabular-nums block mt-0.5">
                      {apertura
                        ? `${apertura.done} / ${apertura.total} tareas`
                        : "Checklist diario"}
                    </span>
                  </div>
                </div>
                <span className="w-11 h-11 rounded-full bg-surface border border-outline-variant text-on-surface flex items-center justify-center shrink-0 transition-all duration-300 ease-out group-hover:bg-espresso group-hover:text-on-primary group-hover:border-espresso">
                  <ArrowForwardIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>

              <div className="relative my-3">
                <h2 className="font-headline font-semibold text-[2.45rem] leading-[1.06] tracking-[-0.025em] text-on-surface">
                  Apertura
                </h2>
                <p className="font-body text-body-md text-on-surface-variant mt-1.5 line-clamp-1">
                  {apertura?.nextTitle
                    ? `Siguiente: ${apertura.nextTitle}`
                    : apertura && apertura.total > 0
                      ? "Turno de apertura completado"
                      : "Checklist diario de inicio de turno"}
                </p>
              </div>

              <div className="relative pt-3.5 border-t border-outline-variant/70 flex flex-col gap-2.5">
                <div className="w-full h-1.5 rounded-full bg-surface-high/90 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-tertiary to-caramel transition-all duration-500 ease-out"
                    style={{ width: `${apertura?.percent ?? 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container/80 border border-outline-variant/70 font-mono text-[0.7rem] text-on-surface-variant tabular-nums">
                      {apertura?.stations.barra.finalized ? (
                        <CheckIcon className="w-3 h-3 text-success" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            apertura &&
                            apertura.stations.barra.done ===
                              apertura.stations.barra.total &&
                            apertura.stations.barra.total > 0
                              ? "bg-success"
                              : "bg-caramel"
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      Barra{" "}
                      {apertura
                        ? `${apertura.stations.barra.done}/${apertura.stations.barra.total}`
                        : "—"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container/80 border border-outline-variant/70 font-mono text-[0.7rem] text-on-surface-variant tabular-nums">
                      {apertura?.stations.cocina.finalized ? (
                        <CheckIcon className="w-3 h-3 text-success" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            apertura &&
                            apertura.stations.cocina.done ===
                              apertura.stations.cocina.total &&
                            apertura.stations.cocina.total > 0
                              ? "bg-success"
                              : "bg-secondary"
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      Cocina{" "}
                      {apertura
                        ? `${apertura.stations.cocina.done}/${apertura.stations.cocina.total}`
                        : "—"}
                    </span>
                  </div>
                  <span className="font-mono text-label-sm font-semibold text-on-surface tabular-nums shrink-0">
                    {apertura ? `${apertura.percent}%` : "—"}
                  </span>
                </div>
              </div>
            </Link>

            {/* Module 2: Cierre (Deep Roast Velvet Edition) */}
            <Link
              href="/checklist/cierre"
              data-slot="home-module-card"
              data-module-id="cierre"
              style={{ animationDelay: "120ms" }}
              className="silvestre-enter silvestre-card-espresso group relative rounded-[18px] border border-roast/90 ring-1 ring-inset ring-on-primary/[0.06] text-on-primary p-6 flex flex-col justify-between overflow-hidden transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-caramel/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caramel active:translate-y-0 active:scale-[0.99]"
            >
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-12 h-12 rounded-full bg-roast/65 border border-on-primary/12 text-caramel flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
                    <MoonIcon className="w-[22px] h-[22px]" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[0.7rem] tracking-[0.14em] uppercase text-caramel">
                        02 · Tarde
                      </span>
                      {activeShift === "cierre" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-caramel/20 text-caramel font-body text-[0.65rem] font-semibold uppercase tracking-[0.1em]">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-caramel"
                            aria-hidden="true"
                          />
                          Activo
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-label-lg text-on-primary tabular-nums block mt-0.5">
                      {cierre
                        ? `${cierre.done} / ${cierre.total} tareas`
                        : "Checklist diario"}
                    </span>
                  </div>
                </div>
                <span className="w-11 h-11 rounded-full bg-on-primary/[0.08] border border-on-primary/15 text-on-primary flex items-center justify-center shrink-0 transition-all duration-300 ease-out group-hover:bg-caramel group-hover:text-espresso group-hover:border-caramel">
                  <ArrowForwardIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>

              <div className="relative my-3">
                <h2 className="font-headline font-semibold text-[2.45rem] leading-[1.06] tracking-[-0.025em] text-on-primary">
                  Cierre
                </h2>
                <p className="font-body text-body-md text-on-primary/75 mt-1.5 line-clamp-1">
                  {cierre?.nextTitle
                    ? `Siguiente: ${cierre.nextTitle}`
                    : cierre && cierre.total > 0
                      ? "Turno de cierre completado"
                      : "Limpieza de grupos, mermas y control de frío"}
                </p>
              </div>

              <div className="relative pt-3.5 border-t border-on-primary/12 flex flex-col gap-2.5">
                <div className="w-full h-1.5 rounded-full bg-on-primary/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-caramel to-[#d2ab84] transition-all duration-500 ease-out"
                    style={{ width: `${cierre?.percent ?? 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-primary/[0.07] border border-on-primary/12 font-mono text-[0.7rem] text-on-primary/80 tabular-nums">
                      {cierre?.stations.barra.finalized ? (
                        <CheckIcon className="w-3 h-3 text-caramel" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            cierre &&
                            cierre.stations.barra.done ===
                              cierre.stations.barra.total &&
                            cierre.stations.barra.total > 0
                              ? "bg-caramel"
                              : "bg-on-primary/40"
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      Barra{" "}
                      {cierre
                        ? `${cierre.stations.barra.done}/${cierre.stations.barra.total}`
                        : "—"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-primary/[0.07] border border-on-primary/12 font-mono text-[0.7rem] text-on-primary/80 tabular-nums">
                      {cierre?.stations.cocina.finalized ? (
                        <CheckIcon className="w-3 h-3 text-caramel" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            cierre &&
                            cierre.stations.cocina.done ===
                              cierre.stations.cocina.total &&
                            cierre.stations.cocina.total > 0
                              ? "bg-caramel"
                              : "bg-on-primary/40"
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      Cocina{" "}
                      {cierre
                        ? `${cierre.stations.cocina.done}/${cierre.stations.cocina.total}`
                        : "—"}
                    </span>
                  </div>
                  <span className="font-mono text-label-sm font-semibold text-on-primary tabular-nums shrink-0">
                    {cierre ? `${cierre.percent}%` : "—"}
                  </span>
                </div>
              </div>
            </Link>
          </section>

          {/* Right Column: Editorial Photography-Framed Manuals */}
          <section
            aria-label="Manuales operativos"
            className="col-span-12 md:col-span-7 grid grid-rows-2 gap-5 md:gap-6"
          >
            {/* Module 3: Manual de barista */}
            <Link
              href="/calibracion"
              data-slot="home-module-card"
              data-module-id="manual-barista"
              style={{ animationDelay: "180ms" }}
              className="silvestre-enter silvestre-card-photo group relative rounded-[18px] border border-roast/70 ring-1 ring-inset ring-on-primary/15 bg-espresso overflow-hidden flex flex-col justify-between p-6 md:p-7 min-h-[250px] transition-all duration-300 ease-out hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-0 active:scale-[0.99]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/espresso_extraction.jpg"
                alt="Extracción de espresso doble en taza cerámica"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#120f0d]/92 via-[#1a1816]/40 to-[#1a1816]/25"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 ring-1 ring-inset ring-on-primary/12 rounded-[18px] pointer-events-none"
                aria-hidden="true"
              />

              {/* Top Editorial Glass Metadata */}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-espresso/65 backdrop-blur-md border border-on-primary/18 text-on-primary font-mono text-[0.7rem] uppercase tracking-[0.14em]">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-caramel"
                    aria-hidden="true"
                  />
                  03 · Barra
                </span>
                <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-espresso/65 backdrop-blur-md border border-on-primary/18 text-caramel font-mono text-[0.7rem] tracking-[0.06em] tabular-nums">
                  {calibration ? `Ratio ${calibration.ratio}` : "Calibración"}
                </span>
              </div>

              {/* Bottom Title & Live Calibration Strip */}
              <div className="relative z-10 w-full flex items-end justify-between gap-4 text-on-primary">
                <div className="min-w-0">
                  <h2 className="font-headline font-semibold text-[2.3rem] md:text-[2.55rem] leading-[1.05] tracking-[-0.025em]">
                    Manual de barista
                  </h2>
                  <p className="font-body text-body-md text-on-primary/85 mt-1.5">
                    Calibración de espresso, ratios y flujo de extracción
                  </p>
                  {calibrationSpecs.length > 0 ? (
                    <div className="mt-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1 rounded-full bg-on-primary/[0.10] backdrop-blur-sm border border-on-primary/15 font-mono text-[0.72rem] text-on-primary/95 tabular-nums">
                      {calibrationSpecs.map((specText, idx) => (
                        <span key={specText} className="inline-flex items-center gap-3">
                          {idx > 0 ? (
                            <span
                              className="w-px h-2.5 bg-on-primary/30"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{specText}</span>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <span className="w-12 h-12 rounded-full bg-surface-low/95 backdrop-blur-sm text-espresso border border-on-primary/40 shadow-[0_6px_18px_rgba(0,0,0,0.28)] flex items-center justify-center shrink-0 transition-all duration-300 ease-out group-hover:bg-caramel group-hover:border-caramel group-hover:text-espresso">
                  <ArrowForwardIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>

            {/* Module 4: Cocina */}
            <Link
              href="/manual/cocina"
              data-slot="home-module-card"
              data-module-id="cocina"
              style={{ animationDelay: "240ms" }}
              className="silvestre-enter silvestre-card-photo group relative rounded-[18px] border border-roast/70 ring-1 ring-inset ring-on-primary/15 bg-espresso overflow-hidden flex flex-col justify-between p-6 md:p-7 min-h-[250px] transition-all duration-300 ease-out hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-0 active:scale-[0.99]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/avocado_toast.jpg"
                alt="Tostada de masa madre con aguacate, huevos revueltos y tomates cherry asados"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#120f0d]/92 via-[#1a1816]/40 to-[#1a1816]/25"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 ring-1 ring-inset ring-on-primary/12 rounded-[18px] pointer-events-none"
                aria-hidden="true"
              />

              {/* Top Editorial Glass Metadata */}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-espresso/65 backdrop-blur-md border border-on-primary/18 text-on-primary font-mono text-[0.7rem] uppercase tracking-[0.14em]">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-secondary-container"
                    aria-hidden="true"
                  />
                  04 · Cocina
                </span>
                <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-espresso/65 backdrop-blur-md border border-on-primary/18 text-on-primary/95 font-mono text-[0.7rem] tracking-[0.06em] tabular-nums">
                  {kitchenChipLabel}
                </span>
              </div>

              {/* Bottom Title & Category Tags */}
              <div className="relative z-10 w-full flex items-end justify-between gap-4 text-on-primary">
                <div className="min-w-0">
                  <h2 className="font-headline font-semibold text-[2.3rem] md:text-[2.55rem] leading-[1.05] tracking-[-0.025em]">
                    Cocina
                  </h2>
                  <p className="font-body text-body-md text-on-primary/85 mt-1.5">
                    Recetas y emplatado, mise en place, elaboraciones y limpieza
                  </p>
                  <div className="mt-3 hidden sm:inline-flex flex-wrap items-center gap-1.5">
                    {KITCHEN_SHORT_LABELS.map((label) => (
                      <span
                        key={label}
                        className="px-2.5 py-1 rounded-full bg-on-primary/[0.10] backdrop-blur-sm border border-on-primary/15 font-body text-[0.7rem] font-medium tracking-[0.02em] text-on-primary/90"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="w-12 h-12 rounded-full bg-surface-low/95 backdrop-blur-sm text-espresso border border-on-primary/40 shadow-[0_6px_18px_rgba(0,0,0,0.28)] flex items-center justify-center shrink-0 transition-all duration-300 ease-out group-hover:bg-secondary group-hover:border-secondary group-hover:text-on-secondary">
                  <ArrowForwardIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}
