import assert from "node:assert/strict";
import test from "node:test";
import { readBoundedJson, RequestJsonError, validPinInput } from "./request-json.ts";
import { validateOpsPayload } from "./repositories/ops-validation.ts";

test("bounded JSON uses actual bytes, including streamed and multibyte input", async () => {
  const request = (body: string, headers?: HeadersInit) => new Request("https://fixture.invalid", { method: "POST", body, headers });
  assert.deepEqual(await readBoundedJson(request('{"a":1}'), 7), { a: 1 });
  await assert.rejects(readBoundedJson(request('"ááá"'), 7), (error) => error instanceof RequestJsonError && error.status === 413);
  await assert.rejects(readBoundedJson(request("{}", { "content-length": "500" }), 20), (error) => error instanceof RequestJsonError && error.status === 413);
  await assert.rejects(readBoundedJson(request("{"), 20), (error) => error instanceof RequestJsonError && error.status === 400);
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new TextEncoder().encode('{"a":'));
    controller.enqueue(new TextEncoder().encode('"123456789"}'));
    controller.close();
  } });
  const streamed = new Request("https://fixture.invalid", { method: "POST", body: stream, duplex: "half" } as RequestInit);
  await assert.rejects(readBoundedJson(streamed, 10), (error) => error instanceof RequestJsonError && error.status === 413);
});

test("PIN shape, catalog fields, safe slugs and history limits", () => {
  assert.equal(validPinInput("012345678901"), true);
  for (const value of ["123", "1234567890123", "123a", "1234 ", 1234]) assert.equal(validPinInput(value), false);
  const item = { shift: "apertura", station: "barra", title: "Task", order: 1, required: true };
  assert.equal(validateOpsPayload("saveChecklistItem", item), null);
  assert.ok(validateOpsPayload("saveChecklistItem", { ...item, order: 0 }));
  assert.ok(validateOpsPayload("saveChecklistItem", { ...item, required: "true" }));
  assert.ok(validateOpsPayload("saveChecklistItem", { ...item, title: "x".repeat(201) }));
  assert.ok(validateOpsPayload("saveChecklistItem", { ...item, id: "deleted" }));
  assert.equal(validateOpsPayload("saveChecklistItem", { ...item, id: "existing", expected: { ...item, id: "existing" } }), null);
  assert.equal(validateOpsPayload("getRecipeBySlug", { slug: "café-con-leche" }), null);
  for (const slug of ["..", "/a", "a/b", "a%2fb", "a?b", "a\\b"]) assert.ok(validateOpsPayload("getRecipeBySlug", { slug }));
  const recipe = { slug: "valid", title: "Recipe", category: "barra", summary: "", media: { url: null, alt: "" },
    statusNote: { label: "Vigente", body: "", updatedAt: "2026-12-25T10:00:00Z" }, ingredients: [], steps: [] };
  assert.equal(validateOpsPayload("saveRecipe", recipe), null);
  assert.ok(validateOpsPayload("saveRecipe", { ...recipe, media: { url: "javascript:alert(1)", alt: "" } }));
  assert.ok(validateOpsPayload("saveRecipe", { ...recipe, ingredients: [{ id: "1", name: "", quantity: "", unit: "" }] }));
  assert.ok(validateOpsPayload("saveStaffMember", { name: " " }));
  assert.ok(validateOpsPayload("saveCalibrationSpec", { metrics: [] }));
  const range = { start: "2026-11-30T23:00:00Z", end: "2026-12-31T23:00:00Z" };
  assert.equal(validateOpsPayload("listHistory", { ...range, offset: 200 }), null);
  assert.ok(validateOpsPayload("listHistory", { ...range, offset: -1 }));
  assert.ok(validateOpsPayload("listHistory", { ...range, end: "2027-12-31T23:00:00Z" }));
});

test("catalog identifiers use the same canonical tokens for creation and updates", () => {
  const item = { shift: "apertura", station: "barra", title: "Task", order: 1, required: true };
  const existing = { ...item, id: "ap-barra-1" };
  const recipe = { slug: "valid", title: "Recipe", category: "barra", summary: "", media: { url: null, alt: "" },
    statusNote: { label: "Vigente", body: "", updatedAt: "2026-12-25T10:00:00Z" }, ingredients: [], steps: [] };
  for (const id of [" ap-barra-1 ", "ap-barra-1\n", "\tap-barra-1", "a/b", "../a", "a b", "", null, 123, "x".repeat(129)]) {
    assert.ok(validateOpsPayload("saveChecklistItem", { ...item, creationId: id }));
    assert.ok(validateOpsPayload("saveChecklistItem", { ...item, id, expected: existing }));
    assert.ok(validateOpsPayload("deleteChecklistItem", { id, expected: existing }));
    assert.ok(validateOpsPayload("saveRecipe", { ...recipe, creationId: id }));
    assert.ok(validateOpsPayload("saveRecipe", { ...recipe, id, expectedUpdatedAt: recipe.statusNote.updatedAt }));
  }
  for (const id of ["ap-barra-1", "legacy_task.1:Version", "c4ba49ad-3489-4c45-91f7-b986c2757304"]) {
    assert.equal(validateOpsPayload("saveChecklistItem", { ...item, creationId: id }), null);
    assert.equal(validateOpsPayload("saveRecipe", { ...recipe, creationId: id }), null);
  }
  assert.ok(validateOpsPayload("saveChecklistItem", { ...existing, creationId: "another", expected: existing }));
  assert.ok(validateOpsPayload("saveRecipe", { ...recipe, id: "old", creationId: "new", expectedUpdatedAt: recipe.statusNote.updatedAt }));
});
