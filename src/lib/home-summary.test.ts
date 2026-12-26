import assert from "node:assert/strict";
import test from "node:test";
import { LocalOpsRepository } from "./repositories/local-repository.ts";
import { SupabaseOpsRepository } from "./repositories/supabase-repository.ts";
import { actionRole } from "./repositories/ops-actions.ts";
import { isHomeSummary, validateOpsPayload } from "./repositories/ops-validation.ts";
import { getCafeDateKey } from "./shift-reset.ts";

test("local Home summary follows progress, optional tasks, catalog edits and daily rollover", async () => {
  const repository = new LocalOpsRepository();
  const now = new Date();
  const initial = await repository.getHomeSummary(now);
  assert.ok(isHomeSummary(initial));
  const items = await repository.listChecklistItems();
  for (const shift of ["apertura", "cierre"] as const) {
    const shiftItems = items.filter(item => item.shift === shift);
    assert.equal(initial[shift].total, shiftItems.length);
    assert.equal(initial[shift].nextTitle, shiftItems[0]?.title ?? null);
    assert.equal(initial[shift].done, 0);
  }
  assert.equal(initial.kitchenRecipeCount, (await repository.listRecipes()).filter(recipe => recipe.category !== "barra").length);

  const optional = await repository.saveChecklistItem({
    creationId: "home-optional", shift: "apertura", station: "barra",
    title: "Optional task", order: 10000, required: false,
  });
  const view = await repository.getChecklistView("apertura");
  await repository.saveStaffMember("Home Fixture");
  view.run.stations.barra.responsibleName = "Home Fixture";
  view.run.stations.barra.checkedItemIds = view.items
    .filter(item => item.station === "barra" && item.required).map(item => item.id);
  view.run.stations.barra.finalizedAt = now.toISOString();
  await repository.saveChecklistRun(view.run, "barra");

  let summary = await repository.getHomeSummary();
  assert.ok(isHomeSummary(summary));
  assert.equal(summary.apertura.stations.barra.finalized, true);
  assert.ok(summary.apertura.stations.barra.done < summary.apertura.stations.barra.total);
  assert.equal(summary.apertura.stations.cocina.done, 0);

  await repository.saveChecklistItem({ ...optional, required: true, expected: optional });
  summary = await repository.getHomeSummary();
  assert.equal(summary.apertura.stations.barra.finalized, false);
  assert.equal(summary.apertura.stations.barra.total, view.items.filter(item => item.station === "barra").length);

  const spec = await repository.getCalibrationSpec();
  await repository.saveCalibrationSpec({ ...spec, ratio: "1:3", expectedUpdatedAt: spec.updatedAt });
  assert.equal((await repository.getHomeSummary()).calibration?.ratio, "1:3");

  // Complete every station in both shifts before simulating the next day.
  for (const shift of ["apertura", "cierre"] as const) {
    const view = await repository.getChecklistView(shift);
    let run = view.run;
    for (const station of ["barra", "cocina"] as const) {
      run.stations[station].responsibleName = "Home Fixture";
      run.stations[station].checkedItemIds = view.items.filter(item => item.station === station).map(item => item.id);
      run.stations[station].finalizedAt = now.toISOString();
      run = await repository.saveChecklistRun(run, station);
    }
  }
  const completed = await repository.getHomeSummary();
  for (const shift of ["apertura", "cierre"] as const) {
    assert.equal(completed[shift].done, completed[shift].total);
    for (const station of ["barra", "cocina"] as const) {
      assert.equal(completed[shift].stations[station].finalized, true);
    }
  }

  const nextDay = new Date(now.getTime() + 36 * 3600000);
  const fresh = await repository.getHomeSummary(nextDay);
  for (const shift of ["apertura", "cierre"] as const) {
    assert.equal(fresh[shift].done, 0);
    assert.equal(fresh[shift].total, completed[shift].total);
    const { run } = await repository.getChecklistRun(shift, nextDay);
    assert.equal(run.dateKey, getCafeDateKey(nextDay));
    for (const station of ["barra", "cocina"] as const) {
      assert.equal(fresh[shift].stations[station].finalized, false);
      assert.deepEqual(run.stations[station], { responsibleName: "", checkedItemIds: [], finalizedAt: null });
    }
  }
  const history = await repository.listHistory(now.toISOString(), new Date(nextDay.getTime() + 1000).toISOString());
  const rollovers = history.filter(entry => entry.kind === "rollover");
  assert.equal(rollovers.length, 4);
  assert.deepEqual(await repository.getHomeSummary(nextDay), fresh);
  const sameHistory = await repository.listHistory(now.toISOString(), new Date(nextDay.getTime() + 1000).toISOString());
  assert.equal(sameHistory.filter(entry => entry.kind === "rollover").length, 4);
});

test("Home summary is staff-only, has an empty payload and uses one validated API request", async (t) => {
  assert.equal(actionRole.getHomeSummary, "staff");
  assert.equal(actionRole.getSnapshot, "admin");
  assert.equal(validateOpsPayload("getHomeSummary", {}), null);
  assert.ok(validateOpsPayload("getHomeSummary", { dateKey: "2099-12-24" }));
  const station = { done: 0, total: 0, finalized: false };
  const shift = { done: 0, total: 0, nextTitle: null, stations: { barra: station, cocina: station } };
  const summary = { apertura: shift, cierre: shift, calibration: null, kitchenRecipeCount: 0 };
  assert.ok(isHomeSummary(summary));
  assert.ok(!isHomeSummary({ ...summary, staffNames: ["Private"] }));
  assert.ok(!isHomeSummary({ ...summary, apertura: { ...shift, done: 1 } }));
  assert.ok(!isHomeSummary({ ...summary, kitchenRecipeCount: -1 }));
  assert.ok(!isHomeSummary({ ...summary, calibration: { ratio: "1:2", metrics: [] } }));
  let response: unknown = summary;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/ops");
    assert.equal(init.method, "POST");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(JSON.parse(init.body as string), { action: "getHomeSummary", payload: {} });
    return Response.json({ data: response });
  });
  const repository = new SupabaseOpsRepository();
  assert.deepEqual(await repository.getHomeSummary(), summary);
  assert.equal(fetchMock.mock.callCount(), 1);
  response = { ...summary, kitchenRecipeCount: "0" };
  await assert.rejects(repository.getHomeSummary(), /datos del inicio/);
  assert.equal(fetchMock.mock.callCount(), 2);
});
