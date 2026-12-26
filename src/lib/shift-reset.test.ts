import assert from "node:assert/strict";
import test from "node:test";
import {
  buildChecklistSessionKey,
  createEmptyChecklistRun,
  finalizeStationChecklist,
  getLocalDateKey,
  getCafeDateKey,
  getCafeHour,
  getCafeMonthRange,
  reopenStationChecklist,
  getStationCompletionSummary,
  isChecklistRunStale,
  resolveChecklistRun,
  setStationResponsibleName,
  toggleChecklistItem,
} from "./shift-reset.ts";

test("getLocalDateKey uses local calendar date instead of UTC ISO date", () => {
  const localNight = new Date(2026, 11, 24, 23, 45, 0);
  assert.equal(getLocalDateKey(localNight), "2026-12-24");
});

test("resolveChecklistRun keeps run on the same local date and shift", () => {
  const morning = new Date(2026, 11, 24, 8, 0, 0);
  const later = new Date(2026, 11, 24, 11, 30, 0);

  let run = createEmptyChecklistRun("apertura", morning);
  run = setStationResponsibleName(run, "barra", "Ana", morning);
  run = toggleChecklistItem(run, "barra", "ap-barra-1", morning);

  const resolved = resolveChecklistRun(run, "apertura", later);
  assert.equal(resolved.wasReset, false);
  assert.equal(resolved.run.stations.barra.responsibleName, "Ana");
  assert.deepEqual(resolved.run.stations.barra.checkedItemIds, ["ap-barra-1"]);
});

test("resolveChecklistRun resets run when local date changes", () => {
  for (const [before, after, nextDate] of [
    ["2026-12-24T22:59:59Z", "2026-12-24T23:00:00Z", "2026-12-25"],
    ["2026-07-24T21:59:59Z", "2026-07-24T22:00:00Z", "2026-07-25"],
  ] as const) {
    const dayOne = new Date(before);
    const dayTwo = new Date(after);
    for (const shift of ["apertura", "cierre"] as const) {
      let run = createEmptyChecklistRun(shift, dayOne);
      for (const station of ["barra", "cocina"] as const) {
        run = setStationResponsibleName(run, station, "Luis", dayOne);
        run = toggleChecklistItem(run, station, `${shift}-${station}-1`, dayOne);
        run = finalizeStationChecklist(run, station, dayOne);
      }

      assert.equal(resolveChecklistRun(run, shift, dayOne).run, run);
      assert.equal(isChecklistRunStale(run, shift, dayTwo), true);
      const resolved = resolveChecklistRun(run, shift, dayTwo);
      assert.equal(resolved.wasReset, true);
      assert.equal(resolved.run.sessionKey, buildChecklistSessionKey(nextDate, shift));
      for (const station of ["barra", "cocina"] as const) {
        assert.deepEqual(resolved.run.stations[station], {
          responsibleName: "",
          checkedItemIds: [],
          finalizedAt: null,
        });
      }
      assert.equal(resolveChecklistRun(resolved.run, shift, dayTwo).wasReset, false);
    }
  }
});

test("resolveChecklistRun resets run when shift differs", () => {
  const now = new Date(2026, 11, 24, 14, 0, 0);
  const aperturaRun = createEmptyChecklistRun("apertura", now);
  const resolved = resolveChecklistRun(aperturaRun, "cierre", now);

  assert.equal(resolved.wasReset, true);
  assert.equal(resolved.run.shift, "cierre");
  assert.equal(resolved.run.sessionKey, "2026-12-24::cierre");
});

test("completion summary requires responsible name and all required items", () => {
  const now = new Date(2026, 11, 24, 9, 0, 0);
  const items = [
    {
      id: "i1",
      shift: "apertura" as const,
      station: "barra" as const,
      title: "Required",
      order: 1,
      required: true,
    },
    {
      id: "i2",
      shift: "apertura" as const,
      station: "barra" as const,
      title: "Optional",
      order: 2,
      required: false,
    },
  ];

  let run = createEmptyChecklistRun("apertura", now);
  assert.equal(
    getStationCompletionSummary(items, run, "apertura", "barra").canFinalize,
    false,
  );

  run = toggleChecklistItem(run, "barra", "i1", now);
  assert.equal(
    getStationCompletionSummary(items, run, "apertura", "barra").canFinalize,
    false,
  );

  run = setStationResponsibleName(run, "barra", "Marta", now);
  assert.equal(
    getStationCompletionSummary(items, run, "apertura", "barra").canFinalize,
    true,
  );

  run = finalizeStationChecklist(run, "barra", now);
  assert.ok(run.stations.barra.finalizedAt);

  assert.equal(toggleChecklistItem(run, "barra", "i1", now), run);
  assert.equal(setStationResponsibleName(run, "barra", "Luis", now), run);
  const reopened = reopenStationChecklist(run, "barra");
  assert.equal(reopened.stations.barra.finalizedAt, null);
  assert.deepEqual(reopened.stations.barra.checkedItemIds, ["i1"]);
  assert.deepEqual(reopened.stations.cocina, run.stations.cocina);
  assert.equal(setStationResponsibleName(reopened, "barra", "Luis", now).stations.barra.responsibleName, "Luis");
});

test("café service date follows Madrid midnight in winter and summer", () => {
  for (const [before, after, previousDay, nextDay] of [
    ["2026-12-24T22:59:59Z", "2026-12-24T23:00:00Z", "2026-12-24", "2026-12-25"],
    ["2026-07-24T21:59:59Z", "2026-07-24T22:00:00Z", "2026-07-24", "2026-07-25"],
  ] as const) {
    assert.equal(getCafeDateKey(new Date(before), "Europe/Madrid"), previousDay);
    assert.equal(getCafeDateKey(new Date(after), "Europe/Madrid"), nextDay);
  }
});

test("Madrid clock, monthly boundaries and reset use Madrid time", () => {
  assert.equal(getCafeHour(new Date("2026-07-24T13:00:00Z")), 15);
  assert.equal(createEmptyChecklistRun("cierre", new Date("2026-07-24T22:00:00Z")).dateKey, "2026-07-25");
  assert.deepEqual(getCafeMonthRange("2026-03"), { start: "2026-02-28T23:00:00.000Z", end: "2026-03-31T22:00:00.000Z" });
  assert.deepEqual(getCafeMonthRange("2026-10"), { start: "2026-09-30T22:00:00.000Z", end: "2026-10-31T23:00:00.000Z" });
});
