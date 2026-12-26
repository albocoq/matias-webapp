"use client";

import { useEffect, useMemo, useState } from "react";
import { ScaleIcon } from "@/components/stitch/Icons";
import { AppTopBarSlot, StatusNoteSlot } from "@/components/stitch/ShellSlots";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import type { EspressoCalibrationSpec, EspressoMetricKey } from "@/types/ops";
import { OpsImage } from "./OpsImage";

const METRIC_DOT_CLASSES: Record<EspressoMetricKey, string> = {
  dose: "bg-caramel",
  yield: "bg-tertiary",
  time: "bg-secondary",
  temperature: "bg-roast",
};

export function CalibrationClient() {
  const repo = useMemo(() => getOpsRepository(), []);
  const [spec, setSpec] = useState<EspressoCalibrationSpec | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stop = refreshOps(() => repo
      .getCalibrationSpec()
      .then((data) => {
        if (!active) return;
        setError(null);
        setSpec(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Error al cargar la calibración.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      }));
    return () => {
      active = false;
      stop();
    };
  }, [repo]);

  return (
    <div
      data-route="calibracion"
      className="min-h-screen flex flex-col silvestre-canvas"
    >
      <AppTopBarSlot
        title="Calibración de espresso"
        backHref="/manual/barra"
        backLabel="Volver"
      />

      <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-4 flex flex-col justify-between gap-3">
        {error ? (
          <aside
            role="alert"
            data-slot="error-banner"
            className="rounded-[14px] border border-error/30 border-l-[3px] border-l-error bg-error/10 text-error px-4 py-3 font-body text-body-md"
          >
            {error}
          </aside>
        ) : null}

        {loading || !spec ? (
          <div className="silvestre-card-light flex-1 rounded-[18px] border border-outline-variant p-8 flex items-center justify-center font-body text-body-lg text-on-surface-variant">
            {error ? "Calibración no disponible. Se volverá a intentar al recuperar la conexión." : "Cargando especificación..."}
          </div>
        ) : (
          <article
            data-slot="calibration-spec"
            className="flex-1 flex flex-col justify-between gap-3"
          >
            <header className="silvestre-enter flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-outline-variant/80">
              <div>
                <span className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-tertiary">
                  Parámetros de barra
                </span>
                <h1 className="font-headline font-semibold text-[2rem] leading-[1.06] text-on-surface tracking-[-0.025em] mt-0.5">
                  {spec.name}
                </h1>
                <p className="font-body text-title-md text-on-surface-variant mt-1">
                  {spec.coffeeOrigin}
                </p>
              </div>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-low/90 border border-outline-variant font-body text-[0.82rem] text-on-surface-variant shadow-[0_4px_14px_-12px_rgba(26,24,22,0.2)]">
                <span
                  className="w-2 h-2 rounded-full bg-tertiary"
                  aria-hidden="true"
                />
                Ajustar según el café y el lote
              </span>
            </header>

            <div className="grid grid-cols-12 gap-4 flex-1 items-stretch">
              <div
                data-slot="calibration-photo"
                style={{ animationDelay: "60ms" }}
                className="silvestre-enter silvestre-card-light col-span-12 md:col-span-6 rounded-[18px] border border-outline-variant/90 p-3 flex flex-col"
              >
                <div className="relative flex-1 rounded-[12px] overflow-hidden min-h-[180px] bg-espresso">
                  <OpsImage
                    src={"/images/espresso_scale.jpg"}
                    fill
                    sizes="(min-width: 1320px) 594px, (min-width: 768px) calc(50vw - 66px), calc(100vw - 74px)"
                    alt="Taza de espresso sobre báscula digital junto a portafiltro cargado"
                    className="w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#120f0d]/85 via-transparent to-[#1a1816]/18"
                    aria-hidden="true"
                  />
                  <div
                    className="absolute inset-0 ring-1 ring-inset ring-on-primary/15 rounded-[12px] pointer-events-none"
                    aria-hidden="true"
                  />
                  <div data-slot="calibration-photo-caption" className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <span data-slot="calibration-origin-badge" className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-espresso/75 backdrop-blur-md border border-on-primary/18 text-on-primary font-mono text-[0.72rem] truncate">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-caramel shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{spec.coffeeOrigin}</span>
                    </span>
                    <span className="px-3.5 py-1.5 rounded-full bg-espresso/75 backdrop-blur-md border border-on-primary/18 text-caramel font-mono text-[0.72rem] shrink-0">
                      Doble espresso
                    </span>
                  </div>
                </div>
              </div>

              <div data-slot="calibration-values" className="col-span-12 md:col-span-6 flex flex-col gap-3">
                <section
                  aria-label="Métricas de extracción"
                  data-slot="calibration-metrics"
                  className="grid grid-cols-2 gap-3 flex-1"
                >
                  {spec.metrics.map((metric, idx) => {
                    const isHero = idx === 0;
                    return (
                      <div
                        key={metric.key}
                        data-metric-key={metric.key}
                        style={{ animationDelay: `${100 + idx * 45}ms` }}
                        className={
                          isHero
                            ? "silvestre-enter silvestre-card-espresso rounded-[18px] border border-roast/90 ring-1 ring-inset ring-on-primary/[0.06] text-on-primary p-3 flex flex-col justify-between"
                            : "silvestre-enter silvestre-card-light rounded-[18px] border border-outline-variant/90 text-on-surface p-3 flex flex-col justify-between"
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[0.7rem] uppercase tracking-[0.14em] ${
                              isHero
                                ? "text-caramel"
                                : "text-on-surface-variant"
                            }`}
                          >
                            {metric.label}
                          </span>
                          {isHero ? (
                            <span className="w-8 h-8 rounded-full bg-on-primary/[0.08] border border-on-primary/12 flex items-center justify-center shrink-0">
                              <ScaleIcon className="w-4 h-4 text-caramel" />
                            </span>
                          ) : (
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${METRIC_DOT_CLASSES[metric.key]}`}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <div className="mt-1">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-headline font-semibold text-[2.3rem] leading-none tracking-[-0.03em] tabular-nums">
                              {metric.target}
                            </span>
                            <span
                              className={`font-headline font-medium text-[1.45rem] ${
                                isHero
                                  ? "text-on-primary/70"
                                  : "text-on-surface-variant"
                              }`}
                            >
                              {metric.unit}
                            </span>
                          </div>
                          {metric.tolerance ? (
                            <span
                              className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-full font-mono text-[0.68rem] tabular-nums ${
                                isHero
                                  ? "bg-on-primary/[0.09] text-on-primary/80 border border-on-primary/12"
                                  : "bg-surface-container/85 text-on-surface-variant border border-outline-variant/70"
                              }`}
                            >
                              {metric.tolerance}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </section>

                <div
                  data-slot="calibration-ratio"
                  style={{ animationDelay: "280ms" }}
                  className="silvestre-enter silvestre-card-light rounded-[16px] border border-outline-variant/90 px-4 py-2.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-1.5 h-7 rounded-full bg-gradient-to-b from-tertiary to-caramel"
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[0.74rem] uppercase tracking-[0.14em] text-on-surface-variant">
                      Ratio de extracción
                    </span>
                  </div>
                  <strong className="font-headline font-semibold text-[1.95rem] leading-none text-on-surface tracking-[-0.02em] tabular-nums">
                    {spec.ratio}
                  </strong>
                </div>
              </div>
            </div>

            <section
              aria-label="Pasos del flujo de trabajo"
              data-slot="calibration-workflow"
              style={{ animationDelay: "320ms" }}
              className="silvestre-enter silvestre-card-light rounded-[16px] border border-outline-variant/90 overflow-hidden"
            >
              <ol
                className={`grid grid-cols-1 sm:grid-cols-2 ${
                  spec.workflowSteps.length >= 5
                    ? "md:grid-cols-5"
                    : "md:grid-cols-4"
                } divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/80`}
              >
                {spec.workflowSteps.map((step, index) => (
                  <li
                    key={`cal-step-${index}`}
                    className="px-3 py-2.5 flex flex-col gap-1.5 transition-colors hover:bg-surface-container/35"
                  >
                    <span className="px-2 py-0.5 rounded-full bg-espresso text-caramel font-mono text-[0.68rem] tabular-nums shrink-0 self-start">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="font-body text-[0.86rem] text-on-surface leading-snug">
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <div
              style={{ animationDelay: "360ms" }}
              className="silvestre-enter"
            >
              <StatusNoteSlot
                label="Notas de calibración"
                body={spec.notes}
                updatedAt={spec.updatedAt}
              />
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
