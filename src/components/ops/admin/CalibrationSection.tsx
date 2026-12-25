import { useState, type FormEvent } from "react";
import { getOpsRepository } from "@/lib/repositories";
import type { EspressoCalibrationSpec } from "@/types/ops";
import {
  Field,
  formLines,
  formText,
  inputClass,
  panelClass,
  primaryButton,
  type SaveChange,
} from "./AdminFields";

const metricFields = {
  label: "Etiqueta",
  target: "Objetivo",
  unit: "Unidad",
  tolerance: "Tolerancia",
} as const;

export function CalibrationSection({
  spec,
  saveChange,
}: {
  spec: EspressoCalibrationSpec;
  saveChange: SaveChange;
}) {
  const [metrics, setMetrics] = useState(spec.metrics);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await saveChange(
      () =>
        getOpsRepository().saveCalibrationSpec({
          id: spec.id,
          expectedUpdatedAt: spec.updatedAt,
          name: formText(data, "name"),
          coffeeOrigin: formText(data, "origin"),
          ratio: formText(data, "ratio"),
          metrics,
          workflowSteps: formLines(data, "steps"),
          notes: formText(data, "notes"),
        }),
      "Calibración actualizada.",
    );
  }

  return (
    <form className="mx-auto grid w-full max-w-5xl gap-2" onSubmit={save}>
      <section className={panelClass}>
        <h2 className="mb-2 font-headline text-headline-md">Café en uso</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Nombre">
            <input
              name="name"
              className={inputClass}
              required
              defaultValue={spec.name}
            />
          </Field>
          <Field label="Origen o mezcla">
            <input
              name="origin"
              className={inputClass}
              defaultValue={spec.coffeeOrigin}
            />
          </Field>
          <Field label="Ratio">
            <input
              name="ratio"
              className={inputClass}
              required
              defaultValue={spec.ratio}
            />
          </Field>
        </div>
      </section>
      <section className={panelClass}>
        <h2 className="mb-2 font-headline text-headline-md">
          Parámetros de extracción
        </h2>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {metrics.map((metric, index) => (
            <details
              key={metric.key}
              className="rounded-md border border-outline-variant bg-surface-low"
            >
              <summary className="min-h-12 cursor-pointer px-4 py-3 text-title-md">
                {metric.label}{" "}
                <span className="float-right font-mono text-tertiary">
                  {metric.target} {metric.unit}
                </span>
              </summary>
              <div className="grid grid-cols-2 gap-3 border-t border-outline-variant p-4">
                {(
                  Object.keys(metricFields) as (keyof typeof metricFields)[]
                ).map((field) => (
                  <Field key={field} label={metricFields[field]}>
                    <input
                      className={inputClass}
                      value={metric[field] ?? ""}
                      onChange={(event) => {
                        const next: EspressoCalibrationSpec["metrics"] = [
                          ...metrics,
                        ];
                        next[index] = {
                          ...metric,
                          [field]: event.target.value,
                        };
                        setMetrics(next);
                      }}
                    />
                  </Field>
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>
      <section className={panelClass}>
        <h2 className="mb-2 font-headline text-headline-md">Procedimiento</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Pasos (uno por línea)">
            <textarea
              name="steps"
              rows={4}
              className={inputClass}
              defaultValue={spec.workflowSteps.join("\n")}
            />
          </Field>
          <Field label="Notas">
            <textarea
              name="notes"
              rows={4}
              className={inputClass}
              defaultValue={spec.notes}
            />
          </Field>
        </div>
      </section>
      <button type="submit" className={`${primaryButton} justify-self-end`}>
        Guardar calibración
      </button>
    </form>
  );
}
