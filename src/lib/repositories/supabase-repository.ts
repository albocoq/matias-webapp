import { getCafeDateKey } from "../shift-reset.ts";
import type {
  ChecklistItemInput, ChecklistRun, EspressoCalibrationSpecInput, RecipeCategory,
  RecipeOrPrepInput, ShiftType, Station,
} from "@/types/ops";
import { actionRole, type OpsAction } from "./ops-actions.ts";
import { isHomeSummary, isRecord } from "./ops-validation.ts";
import type { OpsRepository } from "./types";

async function call<M extends OpsAction>(
  action: M, payload: object = {},
): Promise<Awaited<ReturnType<OpsRepository[M]>>> {
  const url = actionRole[action] === "admin" ? "/api/admin/ops" : "/api/ops";
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ action, payload }),
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor. Comprueba la conexión.");
  }
  if (response.status === 401) {
    const login = new URL("/login", window.location.origin);
    if (actionRole[action] === "admin") login.searchParams.set("mode", "admin");
    login.searchParams.set("next", window.location.pathname + window.location.search);
    window.location.replace(login);
    throw new Error("La sesión ha caducado. Vuelve a ingresar el código.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !isRecord(body) || !("data" in body)) {
    throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : "No se pudo completar la operación.");
  }
  if (action === "getHomeSummary" && !isHomeSummary(body.data)) {
    throw new Error("No se pudieron leer los datos del inicio.");
  }
  return body.data as Awaited<ReturnType<OpsRepository[M]>>;
}

export class SupabaseOpsRepository implements OpsRepository {
  readonly providerName = "supabase" as const;

  getHomeSummary() { return call("getHomeSummary"); }
  listStaffNames() { return call("listStaffNames"); }
  saveStaffMember(name: string, previousName?: string) {
    return call("saveStaffMember", { name, previousName });
  }
  deleteStaffMember(name: string) { return call("deleteStaffMember", { name }); }

  listChecklistItems(filters?: { shift?: ShiftType; station?: Station }) {
    return call("listChecklistItems", filters);
  }
  saveChecklistItem(input: ChecklistItemInput) { return call("saveChecklistItem", input); }
  deleteChecklistItem(id: string, expected: import("@/types/ops").ChecklistItem) { return call("deleteChecklistItem", { id, expected }); }

  getChecklistView(shift: ShiftType) { return call("getChecklistView", { shift }); }
  getChecklistRun(shift: ShiftType, now?: Date) {
    return call("getChecklistRun", { shift, dateKey: now ? getCafeDateKey(now) : undefined });
  }
  saveChecklistRun(run: ChecklistRun, station?: Station) {
    return call("saveChecklistRun", { run, station, dateKey: run.dateKey });
  }
  resetChecklistRun(shift: ShiftType, now?: Date) {
    return call("resetChecklistRun", { shift, dateKey: now ? getCafeDateKey(now) : undefined });
  }
  resetAllDailyChecklists(now?: Date) {
    return call("resetAllDailyChecklists", { dateKey: now ? getCafeDateKey(now) : undefined });
  }

  listRecipes(category?: RecipeCategory) { return call("listRecipes", { category }); }
  getRecipeBySlug(slug: string) { return call("getRecipeBySlug", { slug }); }
  saveRecipe(input: RecipeOrPrepInput) { return call("saveRecipe", input); }
  deleteRecipe(id: string, expectedUpdatedAt: string) { return call("deleteRecipe", { id, expectedUpdatedAt }); }

  getCalibrationSpec() { return call("getCalibrationSpec"); }
  saveCalibrationSpec(input: EspressoCalibrationSpecInput) {
    return call("saveCalibrationSpec", input);
  }
  listHistory(start: string, end: string, offset = 0) { return call("listHistory", { start, end, offset }); }
  getSnapshot(now?: Date) { return call("getSnapshot", { dateKey: now ? getCafeDateKey(now) : undefined }); }
}
