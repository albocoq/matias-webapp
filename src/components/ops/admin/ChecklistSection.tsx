import { useState, type FormEvent } from "react";
import { MoonIcon, SunIcon } from "@/components/stitch/Icons";
import { SHIFT_LABELS, STATIONS } from "@/lib/ops-catalog";
import { getOpsRepository } from "@/lib/repositories";
import type { ChecklistItem, ShiftType, Station } from "@/types/ops";
import {
  EditorActions,
  Field,
  formText,
  inputClass,
  panelClass,
  secondaryButton,
  type SaveChange,
} from "./AdminFields";

import { SortableTaskList } from "./SortableTaskList";

type TaskEditor = { station: Station; item?: ChecklistItem; creationId?: string };

export function ChecklistSection({
  items,
  saveChange,
}: {
  items: ChecklistItem[];
  saveChange: SaveChange;
}) {
  const [shift, setShift] = useState<ShiftType>("apertura");
  const [editor, setEditor] = useState<TaskEditor | null>(null);
  const repo = getOpsRepository();
  const item = editor?.item;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nextShift = formText(data, "shift") as ShiftType;
    if (
      await saveChange(
        () =>
          repo.saveChecklistItem({
            id: item?.id,
            expected: item,
            creationId: editor?.creationId,
            title: formText(data, "title"),
            notes: formText(data, "notes"),
            shift: nextShift,
            station: formText(data, "station") as Station,
            order: Number(data.get("order")),
            required: data.has("required"),
          }),
        "Tarea guardada.",
      )
    ) {
      setShift(nextShift);
      setEditor(null);
    }
  }

  async function remove() {
    if (item && window.confirm(`¿Eliminar la tarea «${item.title}»?`)) {
      if (
        await saveChange(
          () => repo.deleteChecklistItem(item.id, item),
          "Tarea eliminada.",
        )
      )
        setEditor(null);
    }
  }

  const tasks = items.filter((task) => task.shift === shift);
  if (editor) {
    const nextOrder =
      Math.max(
        0,
        ...tasks
          .filter((task) => task.station === editor.station)
          .map((task) => task.order),
      ) + 1;
    return (
      <form
        onSubmit={save}
        className={`${panelClass} mx-auto grid w-full max-w-3xl gap-5`}
      >
        <h2 className="font-headline text-headline-md">
          {item ? "Editar tarea" : "Nueva tarea"}
        </h2>
        <Field label="Título">
          <input
            className={inputClass}
            name="title"
            autoFocus
            defaultValue={item?.title}
            required
            pattern=".*\S.*"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Turno">
            <select name="shift" defaultValue={shift} className={inputClass}>
              <option value="apertura">Apertura</option>
              <option value="cierre">Cierre</option>
            </select>
          </Field>
          <Field label="Estación">
            <select
              name="station"
              defaultValue={editor.station}
              className={inputClass}
            >
              {STATIONS.map((station) => (
                <option key={station.id} value={station.id}>
                  {station.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Orden">
            <input
              name="order"
              type="number"
              min={1}
              required
              defaultValue={item?.order ?? nextOrder}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Notas (opcional)">
          <textarea
            name="notes"
            rows={2}
            defaultValue={item?.notes}
            className={inputClass}
          />
        </Field>
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            name="required"
            defaultChecked={item?.required ?? true}
            className="size-5 accent-olive"
          />
          Tarea obligatoria
        </label>
        <EditorActions
          onCancel={() => setEditor(null)}
          onDelete={item ? remove : undefined}
        />
      </form>
    );
  }

  return (
    <section className="grid gap-5">
      <div
        role="group"
        aria-label="Turno"
        className="inline-flex w-fit gap-1 rounded-full border border-outline-variant bg-surface-low p-1"
      >
        {(["apertura", "cierre"] as const).map((value) => {
          const Icon = value === "apertura" ? SunIcon : MoonIcon;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={shift === value}
              onClick={() => setShift(value)}
              className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-label-lg ${shift === value ? "bg-espresso text-on-primary" : "hover:bg-surface-container"}`}
            >
              <Icon className="size-5" />
              {SHIFT_LABELS[value]}
            </button>
          );
        })}
      </div>
      <div className="grid items-start gap-5 md:grid-cols-2">
        {STATIONS.map((station) => {
          const stationTasks = tasks.filter(
            (task) => task.station === station.id,
          );
          return (
            <section
              key={station.id}
              className="silvestre-card-light overflow-hidden rounded-lg border border-outline-variant"
            >
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-container px-4 py-3">
                <h2 className="font-headline text-headline-md">
                  {station.label}
                </h2>
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setEditor({ station: station.id, creationId: crypto.randomUUID?.() })}
                  aria-label={`Añadir tarea de ${station.label}`}
                >
                  Añadir tarea
                </button>
              </header>
              {stationTasks.length ? (
                <SortableTaskList
                  key={shift}
                  tasks={stationTasks}
                  onEdit={(task) =>
                    setEditor({ station: station.id, item: task })
                  }
                  onMove={(task, order) =>
                    saveChange(
                      () => repo.saveChecklistItem({ ...task, order, expected: task }),
                      `Tarea movida a la posición ${order}.`,
                      true,
                    )
                  }
                />
              ) : (
                <p className="p-5 text-on-surface-variant">
                  Este turno todavía no tiene tareas en {station.label}.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
