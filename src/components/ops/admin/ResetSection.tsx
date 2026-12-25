import { MoonIcon, SunIcon } from "@/components/stitch/Icons";
import { SHIFT_LABELS, STATIONS } from "@/lib/ops-catalog";
import { getOpsRepository } from "@/lib/repositories";
import type { OpsDataSnapshot, ShiftType } from "@/types/ops";
import { panelClass, secondaryButton, type SaveChange } from "./AdminFields";

export function ResetSection({
  runs,
  saveChange,
}: {
  runs: OpsDataSnapshot["checklistRuns"];
  saveChange: SaveChange;
}) {
  async function reset(shift: ShiftType | "all") {
    const label =
      shift === "all" ? "ambos turnos" : SHIFT_LABELS[shift].toLowerCase();
    if (
      !window.confirm(
        `¿Reiniciar ${label}? Se borrarán las marcas y los responsables de hoy.`,
      )
    )
      return;
    const repo = getOpsRepository();
    const date = repo.providerName === "supabase"
      ? new Date(runs[shift === "all" ? "apertura" : shift].dateKey + "T12:00:00Z")
      : undefined;
    await saveChange(
      () =>
        shift === "all"
          ? repo.resetAllDailyChecklists(date)
          : repo.resetChecklistRun(shift, date),
      `Reinicio completado para ${label}.`,
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-4xl gap-4">
      <p className="text-body-lg text-on-surface-variant">
        El reinicio borra las marcas y los responsables del turno seleccionado.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["apertura", "cierre"] as const).map((shift) => {
          const Icon = shift === "apertura" ? SunIcon : MoonIcon;
          return (
            <article key={shift} className={`${panelClass} grid gap-4`}>
              <header className="flex flex-wrap items-center gap-2">
                <Icon className="size-5 text-tertiary" />
                <h2 className="font-headline text-headline-md">
                  {SHIFT_LABELS[shift]}
                </h2>
                <time className="ml-auto text-body-md text-on-surface-variant">
                  {runs[shift].dateKey}
                </time>
              </header>
              <dl className="divide-y divide-outline-variant">
                {STATIONS.map((station) => (
                  <div
                    key={station.id}
                    className="flex justify-between gap-2 py-2"
                  >
                    <dt>{station.label}</dt>
                    <dd>
                      {runs[shift].stations[station.id].checkedItemIds.length}{" "}
                      completadas
                    </dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => void reset(shift)}
              >
                Reiniciar {shift}
              </button>
            </article>
          );
        })}
      </div>
      <div className="flex justify-end border-t border-outline-variant pt-4">
        <button
          type="button"
          className="min-h-12 rounded-full border border-error/40 px-5 text-label-lg text-error hover:bg-error/10"
          onClick={() => void reset("all")}
        >
          Reiniciar ambos turnos
        </button>
      </div>
    </section>
  );
}
