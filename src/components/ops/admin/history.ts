import { KITCHEN_CATEGORIES, SHIFT_LABELS } from "../../../lib/ops-catalog.ts";
import type {
  HistoryEntry,
  ChecklistItem,
  RecipeOrPrep,
  EspressoCalibrationSpec,
  ChecklistStationState,
} from "@/types/ops";

export const areas = [
  "Servicio",
  "Listas de turno",
  "Equipo",
  "Manual de barra",
  "Manual de cocina",
  "Calibración",
  "Reinicios",
] as const;
type Fields = Record<string, string>;
type Milestone = "start" | "end" | "reopen";

function hasActivity(state: ChecklistStationState) {
  return Boolean(state.responsibleName.trim() || state.checkedItemIds.length || state.finalizedAt);
}

function stationStatus(state: ChecklistStationState) {
  return state.finalizedAt ? "Finalizado" : hasActivity(state) ? "En curso" : "Sin iniciar";
}
function itemFields(item: ChecklistItem): Fields {
  return {
    Título: item.title,
    Turno: SHIFT_LABELS[item.shift],
    Estación: item.station === "barra" ? "Barra" : "Cocina",
    Posición: String(item.order),
    Obligatoria: item.required ? "Sí" : "No",
    Notas: item.notes ?? "",
  };
}
function recipeFields(recipe: RecipeOrPrep): Fields {
  return {
    Título: recipe.title,
    Categoría:
      KITCHEN_CATEGORIES.find((c) => c.id === recipe.category)?.label ??
      "Recetas de barra",
    Enlace: recipe.slug,
    Resumen: recipe.summary,
    Imagen: recipe.media.url ?? "",
    "Texto alternativo": recipe.media.alt,
    "Pie de foto": recipe.media.caption ?? "",
    Ingredientes: recipe.ingredients
      .map((i) => [i.name, i.quantity, i.unit].filter(Boolean).join(" "))
      .join("\n"),
    Pasos: recipe.steps.join("\n"),
    Estado: recipe.statusNote.label,
    Nota: recipe.statusNote.body,
  };
}
function calibrationFields(spec: EspressoCalibrationSpec): Fields {
  return {
    Café: spec.name,
    Origen: spec.coffeeOrigin,
    Ratio: spec.ratio,
    ...Object.fromEntries(
      spec.metrics.map((m) => [
        {
          dose: "Dosis",
          yield: "Rendimiento",
          time: "Tiempo",
          temperature: "Temperatura",
        }[m.key],
        [m.label, m.target, m.unit, m.tolerance].filter(Boolean).join(" "),
      ]),
    ),
    Pasos: spec.workflowSteps.join("\n"),
    Notas: spec.notes,
  };
}
export function describe(entry: HistoryEntry) {
  let area: (typeof areas)[number];
  let title: string;
  let context = "";
  let before: Fields = {};
  let after: Fields = {};
  let milestone: Milestone | null = null;
  switch (entry.kind) {
    case "staff":
      area = "Equipo";
      title = !entry.before
        ? "Persona añadida"
        : !entry.after
          ? "Persona eliminada"
          : "Nombre actualizado";
      context = entry.after ?? entry.before ?? "";
      before = { Nombre: entry.before ?? "" };
      after = { Nombre: entry.after ?? "" };
      break;
    case "item": {
      area = "Listas de turno";
      const task = entry.after ?? entry.before!;
      if (entry.before) before = itemFields(entry.before);
      if (entry.after) after = itemFields(entry.after);
      context = [
        SHIFT_LABELS[task.shift],
        task.station === "barra" ? "Barra" : "Cocina",
        task.title,
      ].join(" · ");
      title = !entry.before
        ? "Tarea creada"
        : !entry.after
          ? "Tarea eliminada"
          : entry.before.order !== entry.after.order
            ? `Posición ${entry.before.order} → ${entry.after.order}`
            : "Tarea actualizada";
      break;
    }
    case "recipe": {
      const recipe = entry.after ?? entry.before!;
      area =
        recipe.category === "barra" ? "Manual de barra" : "Manual de cocina";
      title = !entry.before
        ? "Ficha creada"
        : !entry.after
          ? "Ficha eliminada"
          : "Ficha actualizada";
      context = recipe.title;
      if (entry.before) before = recipeFields(entry.before);
      if (entry.after) after = recipeFields(entry.after);
      break;
    }
    case "calibration":
      area = "Calibración";
      title = "Calibración actualizada";
      context = entry.after.name;
      before = calibrationFields(entry.before);
      after = calibrationFields(entry.after);
      break;
    default: {
      const { before: prev, after: next, tasks, kind } = entry;
      area = kind === "service" ? "Servicio" : "Reinicios";
      const state = kind === "service" ? next : prev;
      const added = next.checkedItemIds.filter(
        (id) => !prev.checkedItemIds.includes(id),
      );
      const removed = prev.checkedItemIds.filter(
        (id) => !next.checkedItemIds.includes(id),
      );
      if (kind === "reset") title = "Reinicio manual";
      else if (kind === "rollover") title = "Reinicio diario";
      else if (next.finalizedAt && !prev.finalizedAt) {
        title = "Fin de turno";
        milestone = "end";
      } else if (prev.finalizedAt && !next.finalizedAt) {
        title = "Turno reabierto";
        milestone = "reopen";
      } else if (!hasActivity(prev) && hasActivity(next)) {
        title = "Inicio de turno";
        milestone = "start";
      } else if (added.length) title = "Tarea completada";
      else if (removed.length) title = "Tarea desmarcada";
      else title = "Responsable actualizado";
      context = [
        SHIFT_LABELS[entry.shift],
        entry.station === "barra" ? "Barra" : "Cocina",
        state.responsibleName || (milestone ? "Sin responsable asignado" : ""),
        milestone === "end"
          ? `${tasks.filter(task => next.checkedItemIds.includes(task.id)).length}/${tasks.length} tareas completadas`
          : null,
        kind === "service"
          ? tasks.find(task => task.id === (added[0] ?? removed[0]))?.title
          : entry.day.split("-").reverse().join("/"),
      ]
        .filter(Boolean)
        .join(" · ");
      before = { Responsable: prev.responsibleName };
      after = { Responsable: next.responsibleName };
      for (const [index, {id, title: label}] of tasks.entries()) {
        const key = `${index + 1}. ${label}`;
        before[key] = prev.checkedItemIds.includes(id)
          ? "Completada"
          : "Pendiente";
        after[key] = next.checkedItemIds.includes(id)
          ? "Completada"
          : "Pendiente";
      }
      before.Estado = stationStatus(prev);
      after.Estado = stationStatus(next);
      break;
    }
  }
  const summary =
    entry.kind === "reset" ||
    entry.kind === "rollover" ||
    (entry.kind === "service" &&
      entry.after.finalizedAt &&
      !entry.before.finalizedAt);
  const fields = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)]),
  ).filter((key) => summary || (before[key] ?? "") !== (after[key] ?? ""));
  return { at: entry.at, area, title, context, before, after, fields, milestone };
}
