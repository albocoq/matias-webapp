import assert from "node:assert/strict";
import test from "node:test";
import { LocalOpsRepository } from "./repositories/local-repository.ts";
import { reopenStationChecklist, setStationResponsibleName } from "./shift-reset.ts";

test("local repository keeps finalization, catalog conflicts and creation retry consistent", async () => {
  const repository = new LocalOpsRepository();
  await repository.saveStaffMember("Fixture A");
  await repository.saveStaffMember("Fixture B");
  const { run, items } = await repository.getChecklistView("apertura");
  const task = items.find(item => item.station === "barra" && item.required)!;
  let next = setStationResponsibleName(run, "barra", "Fixture A");
  next.stations.barra.checkedItemIds = items.filter(item => item.station === "barra").map(item => item.id);
  next = await repository.saveChecklistRun(next, "barra");
  await repository.deleteStaffMember("Fixture A");
  await assert.rejects(repository.saveChecklistRun({
    ...next, stations: { ...next.stations, barra: { ...next.stations.barra, finalizedAt: new Date().toISOString() } },
  }, "barra"), /responsable activo/);
  next = setStationResponsibleName(next, "barra", "Fixture B");
  next.stations.barra.finalizedAt = new Date().toISOString();
  next = await repository.saveChecklistRun(next, "barra");
  const completed = structuredClone(next);
  await repository.saveStaffMember("Fixture Renamed", "Fixture B");
  assert.equal((await repository.getChecklistRun("apertura")).run.stations.barra.responsibleName, "Fixture B");
  await assert.rejects(repository.saveChecklistRun({
    ...next, stations: { ...next.stations, barra: { ...next.stations.barra, responsibleName: "Fixture Renamed", finalizedAt: null } },
  }, "barra"), /Reabre/);
  next = await repository.saveChecklistRun(reopenStationChecklist(next, "barra"), "barra");
  next = setStationResponsibleName(next, "barra", "Fixture Renamed");
  next.stations.barra.finalizedAt = new Date().toISOString();
  next = await repository.saveChecklistRun(next, "barra");
  const changed = await repository.saveChecklistItem({ ...task, notes: "Updated mandatory instruction", expected: task });
  const result = (await repository.getChecklistRun("apertura")).run;
  assert.equal(result.stations.barra.finalizedAt, null);
  assert.ok(!result.stations.barra.checkedItemIds.includes(task.id));
  assert.deepEqual(result.stations.cocina, completed.stations.cocina);
  await assert.rejects(repository.saveChecklistItem({ ...task, expected: task }), /ha cambiado/);
  await repository.deleteChecklistItem(changed.id, changed);
  await assert.rejects(repository.saveChecklistItem({ ...changed, expected: changed }), /ya no existe/);
  const input = { creationId: "local-fixture-creation", shift: "apertura" as const, station: "barra" as const,
    title: "Test creation", order: 1, required: true };
  await assert.rejects(repository.saveChecklistItem({ ...input, creationId: " " + task.id + " " }), /inválido/);
  const creations = await Promise.allSettled([repository.saveChecklistItem(input), repository.saveChecklistItem(input)]);
  assert.equal(creations.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(creations.filter(result => result.status === "rejected").length, 1);
  assert.equal((await repository.listChecklistItems()).filter(item => item.id === input.creationId).length, 1);
  await assert.rejects(repository.saveChecklistItem(input), /ya se creó/);
  const recipe = (await repository.listRecipes())[0]!;
  const { id: recipeId, updatedAt: _recipeTime, ...recipeDocument } = recipe;
  await assert.rejects(repository.saveRecipe({ ...recipeDocument, creationId: " " + recipeId + " " }), /inválido/);
  const recipeCreate = { ...recipeDocument, slug: "local-race-recipe", creationId: "local-race-recipe" };
  const recipeCreations = await Promise.allSettled([repository.saveRecipe(recipeCreate), repository.saveRecipe(recipeCreate)]);
  assert.equal(recipeCreations.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(recipeCreations.filter(result => result.status === "rejected").length, 1);
  const updated = await repository.saveRecipe({ ...recipe, title: "Updated recipe", expectedUpdatedAt: recipe.updatedAt });
  await assert.rejects(repository.deleteRecipe(recipe.id, recipe.updatedAt), /ha cambiado/);
  await repository.deleteRecipe(updated.id, updated.updatedAt);
  await assert.rejects(repository.saveRecipe({ ...updated, expectedUpdatedAt: updated.updatedAt }), /ha cambiado/);
  const calibration = await repository.getCalibrationSpec();
  await repository.saveCalibrationSpec({ ...calibration, ratio: "1:3", expectedUpdatedAt: calibration.updatedAt });
  await assert.rejects(repository.saveCalibrationSpec({ ...calibration, expectedUpdatedAt: calibration.updatedAt }), /ha cambiado/);
});
