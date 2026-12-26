import assert from "node:assert/strict";
import test from "node:test";
import type { ChecklistStationState, HistoryEntry } from "../../../types/ops.ts";
import { describe } from "./history.ts";

test("turn history distinguishes recorded start, completion, reopening and daily reset", () => {
  const at = "2026-12-26T08:00:00Z";
  const empty: ChecklistStationState = { responsibleName: "", checkedItemIds: [], finalizedAt: null };
  const started = { ...empty, responsibleName: "Ana" };
  const checked = { ...started, checkedItemIds: ["task-1"] };
  const ended = { ...checked, finalizedAt: at };

  for (const shift of ["apertura", "cierre"] as const) {
    for (const station of ["barra", "cocina"] as const) {
      const event = (before: ChecklistStationState, after: ChecklistStationState, kind: "service" | "rollover" | "reset" = "service"): HistoryEntry => ({
        at, kind, before, after, shift, station, day: "2026-12-26",
        tasks: [{ id: "task-1", title: "Preparar estación" }],
      });
      const start = describe(event(empty, started));
      assert.equal(start.milestone, "start");
      assert.equal(start.before.Estado, "Sin iniciar");
      assert.equal(start.after.Estado, "En curso");
      assert.match(start.context, /Ana/);
      assert.equal(describe(event(started, checked)).milestone, null);
      assert.equal(describe(event(checked, { ...checked, responsibleName: "Luis" })).milestone, null);

      const end = describe(event(checked, ended));
      assert.equal(end.milestone, "end");
      assert.equal(end.after.Estado, "Finalizado");
      assert.match(end.context, /1\/1 tareas completadas/);
      assert.equal(describe(event(ended, checked)).milestone, "reopen");
      assert.equal(describe(event(ended, empty, "reset")).milestone, null);
      const rollover = describe(event(ended, empty, "rollover"));
      assert.equal(rollover.milestone, null);
      assert.equal(rollover.title, "Reinicio diario");
      assert.equal(rollover.after.Estado, "Sin iniciar");
    }
  }
});
