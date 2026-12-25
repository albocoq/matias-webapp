"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircleIcon,
  CheckIcon,
  InfoIcon,
  MoonIcon,
  PersonIcon,
  SunIcon,
} from "@/components/stitch/Icons";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { SHIFT_LABELS, STATIONS } from "@/lib/ops-catalog";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import {
  finalizeStationChecklist,
  reopenStationChecklist,
  CAFE_TIME_ZONE,
  getStationCompletionSummary,
  setStationResponsibleName,
  toggleChecklistItem,
} from "@/lib/shift-reset";
import type {
  ChecklistItem,
  ChecklistRun,
  ShiftType,
  Station,
} from "@/types/ops";

export interface ChecklistClientProps {
  shift: ShiftType;
}

export function ChecklistClient({ shift }: ChecklistClientProps) {
  const repo = useMemo(() => getOpsRepository(), []);
  const [station, setStation] = useState<Station>("barra");
  const [staffNames, setStaffNames] = useState<string[]>([]);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [run, setRun] = useState<ChecklistRun | null>(null);
  const [resetNotice, setResetNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const saving = useRef(false);
  const readVersion = useRef(0);
  const lastDate = useRef<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadChecklist = useCallback(async () => {
    if (saving.current) return;
    const version = ++readVersion.current;
    try {
      const resolution = await repo.getChecklistView(shift);
      if (version !== readVersion.current || saving.current) return;
      setStaffNames(resolution.staffNames);
      setItems(resolution.items);
      setRun(resolution.run);
      setError(null);
      if (resolution.wasReset || (lastDate.current && lastDate.current !== resolution.run.dateKey)) {
        setResetNotice(true);
      }
      lastDate.current = resolution.run.dateKey;
    } catch (err) {
      if (version !== readVersion.current) return;
      setError(err instanceof Error ? err.message : "Error al cargar el checklist.");
    } finally {
      if (version === readVersion.current) setLoading(false);
    }
  }, [repo, shift]);

  useEffect(() => {
    const stop = refreshOps(loadChecklist);
    return () => {
      stop();
      readVersion.current++;
    };
  }, [loadChecklist]);

  const persistRun = useCallback(
    async (nextRun: ChecklistRun) => {
      if (saving.current || error) return;
      saving.current = true;
      readVersion.current++;
      setWriteError(null);
      setIsSaving(true);
      setError(null);
      try {
        setRun(await repo.saveChecklistRun(nextRun, station));
      } catch (err) {
        saving.current = false;
        await loadChecklist();
        setWriteError(
          err instanceof Error ? err.message : "No se pudo guardar el progreso.",
        );
      } finally {
        saving.current = false;
        setIsSaving(false);
      }
    },
    [repo, station, loadChecklist, error],
  );

  const stationItems = useMemo(
    () => items.filter((item) => item.station === station),
    [items, station],
  );

  const stationSummaries = useMemo(() => {
    if (!run) return null;
    return {
      barra: getStationCompletionSummary(items, run, shift, "barra"),
      cocina: getStationCompletionSummary(items, run, shift, "cocina"),
    };
  }, [items, run, shift]);

  const summary = stationSummaries ? stationSummaries[station] : null;
  const stationState = run?.stations[station] ?? null;
  const checkedSet = useMemo(
    () => new Set(stationState?.checkedItemIds ?? []),
    [stationState],
  );

  const handleResponsibleChange = (value: string) => {
    if (!run) return;
    setResetNotice(false);
    void persistRun(setStationResponsibleName(run, station, value));
  };

  const handleToggleItem = (itemId: string) => {
    if (!run) return;
    setResetNotice(false);
    void persistRun(toggleChecklistItem(run, station, itemId));
  };

  const handleFinalize = () => {
    if (!run || !summary?.canFinalize || !staffNames.includes(run.stations[station].responsibleName)) return;
    void persistRun(finalizeStationChecklist(run, station));
  };

  const completionPct =
    summary && summary.total > 0
      ? Math.round((summary.completed / summary.total) * 100)
      : 0;

  const isApertura = shift === "apertura";
  const hasResponsible = Boolean(stationState && staffNames.includes(stationState.responsibleName));
  const missingRequired = summary
    ? Math.max(0, summary.requiredTotal - summary.requiredCompleted)
    : 0;

  return (
    <div
      data-route="checklist"
      data-shift={shift}
      data-station={station}
      className="min-h-screen flex flex-col silvestre-canvas"
    >
      <AppTopBarSlot
        title={SHIFT_LABELS[shift]}
        backHref="/"
        meta={
          run ? (
            <span data-slot="session-key" className="font-mono tabular-nums">
              {run.dateKey} · {SHIFT_LABELS[shift]}
            </span>
          ) : null
        }
      />

      <section className="relative z-10 bg-surface-low/80 backdrop-blur-md px-6 md:px-8 py-2 border-b border-outline-variant/85 shadow-[0_6px_20px_-16px_rgba(26,24,22,0.25)]">
        <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span
              className={
                isApertura
                  ? "w-12 h-12 rounded-full bg-tertiary-container text-on-tertiary-container border border-tertiary/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] flex items-center justify-center shrink-0"
                  : "w-12 h-12 rounded-full bg-gradient-to-br from-roast to-espresso text-caramel border border-roast/80 shadow-[0_4px_12px_-4px_rgba(26,24,22,0.45)] flex items-center justify-center shrink-0"
              }
            >
              {isApertura ? (
                <SunIcon className="w-[22px] h-[22px]" />
              ) : (
                <MoonIcon className="w-[22px] h-[22px]" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-tertiary">
                  {isApertura ? "01 · Turno mañana" : "02 · Turno tarde"}
                </span>
              </div>
              <h1 className="font-headline font-semibold text-[1.65rem] leading-[1.1] text-on-surface tracking-[-0.02em]">
                Checklist de {SHIFT_LABELS[shift].toLowerCase()}
              </h1>
              <p
                data-slot="checklist-progress"
                className="font-mono text-[0.8rem] text-on-surface-variant tabular-nums mt-0.5"
              >
                {summary
                  ? `${summary.completed} / ${summary.total} tareas · Obligatorias ${summary.requiredCompleted}/${summary.requiredTotal}`
                  : "Cargando progreso..."}
              </p>
            </div>
          </div>

          <div
            aria-label="Cambiar turno"
            className="inline-flex rounded-full border border-outline-variant bg-surface/90 p-1 gap-1 shadow-[inset_0_1px_2px_rgba(26,24,22,0.06)]"
          >
            <Link
              href="/checklist/apertura"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 rounded-full font-body text-label-lg transition-all duration-state-change ease-state-change ${
                isApertura
                  ? "bg-tertiary text-on-tertiary shadow-[0_4px_12px_-4px_rgba(138,94,59,0.5)]"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/70"
              }`}
            >
              <SunIcon className="w-4 h-4" />
              <span>Apertura</span>
            </Link>
            <Link
              href="/checklist/cierre"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 rounded-full font-body text-label-lg transition-all duration-state-change ease-state-change ${
                !isApertura
                  ? "bg-espresso text-on-primary shadow-[0_4px_12px_-4px_rgba(26,24,22,0.45)]"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/70"
              }`}
            >
              <MoonIcon className="w-4 h-4" />
              <span>Cierre</span>
            </Link>
          </div>
        </div>
      </section>

      <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-3 flex flex-col justify-between gap-3">
        {resetNotice ? (
          <aside
            role="status"
            data-slot="reset-notice"
            className="silvestre-enter rounded-[14px] border border-secondary/25 border-l-[3px] border-l-secondary bg-secondary-container/90 text-on-secondary-container px-4 py-3 flex items-center gap-3 font-body text-body-md shadow-[0_6px_18px_-14px_rgba(75,93,54,0.4)]"
          >
            <InfoIcon className="w-5 h-5 shrink-0" />
            <span>
              Se inició un nuevo checklist para la fecha y turno actuales.
            </span>
          </aside>
        ) : null}

        {error || writeError ? (
          <aside
            role="alert"
            data-slot="error-banner"
            className="rounded-[14px] border border-error/30 border-l-[3px] border-l-error bg-error/10 text-error px-4 py-3 font-body text-body-md"
          >
            {error || writeError}
          </aside>
        ) : null}

        <div className="silvestre-enter flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Selector de estación"
            data-slot="station-toggle"
            className="inline-flex rounded-full border border-outline-variant bg-surface-low p-1 gap-1 shadow-[0_6px_18px_-14px_rgba(26,24,22,0.22)]"
          >
            {STATIONS.map((entry) => {
              const active = station === entry.id;
              const entrySummary = stationSummaries?.[entry.id];
              const entryFinalized = Boolean(
                run?.stations[entry.id].finalizedAt,
              );
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-pressed={active}
                  onClick={() => setStation(entry.id)}
                  className={`inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full font-body text-label-lg transition-all duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98] ${
                    active
                      ? "bg-secondary text-on-secondary shadow-[0_4px_12px_-4px_rgba(93,97,59,0.55)]"
                      : "bg-transparent text-on-surface hover:bg-surface-container/80"
                  }`}
                >
                  <span>{entry.label}</span>
                  {entrySummary ? (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[0.7rem] tabular-nums ${
                        active
                          ? "bg-on-secondary/20 text-on-secondary"
                          : "bg-surface-container text-on-surface-variant"
                      }`}
                    >
                      {entryFinalized ? (
                        <CheckIcon className="w-3 h-3" />
                      ) : null}
                      {entrySummary.completed}/{entrySummary.total}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            data-slot="responsible-input"
            className="flex items-center gap-3 flex-1 max-w-lg justify-end min-w-[260px]"
          >
            <label
              htmlFor="responsible-name"
              className="font-body text-label-lg text-on-surface whitespace-nowrap"
            >
              Responsable
            </label>
            <div className="relative w-full max-w-xs">
              <PersonIcon
                className={`w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                  hasResponsible ? "text-secondary" : "text-on-surface-variant"
                }`}
              />
              <select
                id="responsible-name"
                value={stationState?.responsibleName ?? ""}
                disabled={isSaving || Boolean(error) || !stationState || Boolean(stationState.finalizedAt) || staffNames.length === 0}
                onChange={(event) => handleResponsibleChange(event.target.value)}
                className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-full border border-outline bg-surface-low text-on-surface font-body text-body-lg shadow-[0_4px_14px_-12px_rgba(26,24,22,0.2)] transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-tertiary/25 disabled:opacity-60"
              >
                <option value="" disabled>Selecciona un nombre</option>
                {stationState?.responsibleName && !staffNames.includes(stationState.responsibleName) && (
                  <option value={stationState.responsibleName}>{stationState.responsibleName}</option>
                )}
                {staffNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          </div>
        </div>
        {stationState && staffNames.length === 0 && (
          <p className="text-on-surface-variant">
            Para añadir nombres, abre Equipo en Administración.
          </p>
        )}

        <div className="flex items-center gap-3.5">
          <div className="flex-1 h-2 rounded-full bg-surface-high/90 overflow-hidden shadow-[inset_0_1px_2px_rgba(26,24,22,0.08)]">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                completionPct === 100
                  ? "bg-gradient-to-r from-success to-secondary"
                  : isApertura
                    ? "bg-gradient-to-r from-tertiary to-caramel"
                    : "bg-gradient-to-r from-roast to-caramel"
              }`}
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <span className="font-mono text-label-sm font-semibold text-on-surface tabular-nums min-w-[40px] text-right">
            {completionPct}%
          </span>
        </div>

        {loading || !run || !stationState || !summary ? (
          <div
            data-slot="loading-state"
            className="silvestre-card-light flex-1 rounded-[18px] border border-outline-variant p-8 flex items-center justify-center font-body text-body-lg text-on-surface-variant"
          >
            {error ? "Checklist no disponible. Se volverá a intentar al recuperar la conexión." : "Cargando checklist..."}
          </div>
        ) : (
          <>
            {stationState.finalizedAt ? (
              <div
                data-slot="finalized-status"
                className="silvestre-enter rounded-[14px] border border-secondary/30 bg-gradient-to-r from-secondary-container to-surface-low text-on-secondary-container px-5 py-3 shadow-[0_8px_22px_-16px_rgba(75,93,54,0.45)] flex items-center justify-between gap-3 font-body text-body-md"
              >
                <span className="inline-flex items-center gap-2.5 font-semibold">
                  <CheckCircleIcon className="w-5 h-5 text-success" />
                  Turno finalizado por {stationState.responsibleName || "equipo"}
                </span>
                <span className="px-3 py-1 rounded-full bg-surface-low/80 border border-secondary/20 font-mono text-[0.72rem] tabular-nums">
                  {new Date(stationState.finalizedAt).toLocaleTimeString(
                    "es-ES",
                    { hour: "2-digit", minute: "2-digit", timeZone: CAFE_TIME_ZONE },
                  )}
                </span>
              </div>
            ) : null}

            <section
              aria-label="Lista de tareas"
              data-slot="checklist-items"
              style={{ animationDelay: "70ms" }}
              className="silvestre-enter silvestre-card-light flex-1 rounded-[18px] border border-outline-variant/90 p-3 flex flex-col justify-center"
            >
              {stationItems.length === 0 ? (
                <p className="text-center font-body text-body-lg text-on-surface-variant py-10">
                  No hay tareas configuradas para esta estación.
                </p>
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {stationItems.map((item, idx) => {
                    const checked = checkedSet.has(item.id);
                    const num = String(idx + 1).padStart(2, "0");
                    return (
                      <li
                        key={item.id}
                        data-item-id={item.id}
                        data-required={item.required}
                      >
                        <button
                          type="button"
                          disabled={isSaving || Boolean(error) || Boolean(stationState.finalizedAt)}
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => handleToggleItem(item.id)}
                          className={`group w-full h-full min-h-[56px] py-2 px-3 flex items-start gap-2.5 border rounded-[14px] text-left transition-all duration-200 ease-out focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.99] ${
                            checked
                              ? "bg-secondary-container/50 border-secondary/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
                              : "bg-surface/75 border-outline-variant/85 shadow-[0_2px_8px_-6px_rgba(26,24,22,0.18)] hover:border-tertiary/55 hover:bg-surface-low hover:-translate-y-px"
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-8 h-8 rounded-[10px] border-2 flex items-center justify-center shrink-0 transition-all duration-200 ${
                              checked
                                ? "bg-olive border-olive text-on-secondary shadow-[0_3px_10px_-3px_rgba(93,97,59,0.65)] scale-[1.02]"
                                : "bg-surface-low border-outline text-transparent group-hover:border-tertiary"
                            }`}
                          >
                            <CheckIcon
                              className={`w-[18px] h-[18px] transition-transform duration-200 ${
                                checked ? "scale-100" : "scale-50"
                              }`}
                            />
                          </span>
                          <span className="mt-1.5 font-mono text-[0.72rem] text-tertiary/80 tabular-nums shrink-0">
                            {num}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-start justify-between gap-2">
                              <span
                                className={`font-body text-[0.98rem] font-medium leading-snug transition-colors ${
                                  checked
                                    ? "text-on-surface-variant line-through decoration-on-surface-variant/50"
                                    : "text-on-surface"
                                }`}
                              >
                                {item.title}
                              </span>
                              {item.required ? (
                                <span
                                  className={`mt-0.5 px-2.5 py-0.5 rounded-full font-mono text-[0.65rem] uppercase tracking-[0.08em] shrink-0 border ${
                                    checked
                                      ? "bg-secondary/10 border-secondary/20 text-secondary"
                                      : "bg-tertiary-container/80 border-tertiary/20 text-on-tertiary-container"
                                  }`}
                                >
                                  Oblig.
                                </span>
                              ) : null}
                            </span>
                            {item.notes ? (
                              <span className="block font-body text-[0.82rem] text-on-surface-variant mt-1 leading-snug">
                                {item.notes}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
              
            <footer data-slot="checklist-actions" className="flex flex-col md:flex-row md:items-center gap-2">
              <button
                type="button"
                disabled={
                  isSaving || Boolean(error) || !summary.canFinalize || !hasResponsible || Boolean(stationState.finalizedAt)
                }
                onClick={handleFinalize}
                className={`w-full md:flex-1 inline-flex items-center justify-center gap-3 min-h-[48px] px-6 py-2 rounded-full font-headline font-semibold text-[1.28rem] tracking-[-0.01em] transition-all duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.99] disabled:cursor-not-allowed ${
                  stationState.finalizedAt
                    ? "bg-success text-on-success shadow-[0_8px_22px_-10px_rgba(75,93,54,0.65)]"
                    : summary.canFinalize
                      ? "silvestre-card-espresso text-on-primary border border-roast hover:border-caramel/60"
                      : "bg-espresso/35 text-on-primary/80 border border-outline-variant/60"
                }`}
              >
                <CheckCircleIcon className="w-6 h-6" />
                <span>
                  {stationState.finalizedAt
                    ? "Turno finalizado"
                    : `Finalizar ${SHIFT_LABELS[shift].toLowerCase()}`}
                </span>
              </button>

              {stationState.finalizedAt && (
                <button type="button" disabled={isSaving || Boolean(error)}
                  className="min-h-12 w-full md:flex-1 rounded-full border border-outline text-label-lg"
                  onClick={() => { if (run && window.confirm("¿Reabrir esta estación?")) void persistRun(reopenStationChecklist(run, station)); }}>
                  Reabrir checklist
                </button>
              )}
              {!stationState.finalizedAt && (!summary.canFinalize || !hasResponsible) ? (
                <div className="flex flex-wrap items-center justify-center gap-2 md:max-w-[45%]">
                  {!hasResponsible ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-low/90 border border-outline-variant font-body text-[0.78rem] text-on-surface-variant">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-warning"
                        aria-hidden="true"
                      />
                      Selecciona un responsable
                    </span>
                  ) : null}
                  {missingRequired > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-low/90 border border-outline-variant font-body text-[0.78rem] text-on-surface-variant tabular-nums">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-tertiary"
                        aria-hidden="true"
                      />
                      {missingRequired === 1
                        ? "Falta 1 tarea obligatoria"
                        : `Faltan ${missingRequired} tareas obligatorias`}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
