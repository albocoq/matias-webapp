import type {
  ChecklistItem,
  ChecklistItemInput,
  ChecklistRun,
  ChecklistRunResolution,
  EspressoCalibrationSpec,
  EspressoCalibrationSpecInput,
  KitchenCategory,
  OpsDataSnapshot,
  RecipeOrPrep,
  RecipeOrPrepInput,
  ShiftType,
  Station,
} from "@/types/ops";

/**
 * Data service contract for all café operations pages.
 * Swap `local-repository.ts` for `supabase-repository.ts` without rewriting routes.
 */
export interface OpsRepository {
  readonly providerName: "local" | "supabase";

  // Checklists (definitions)
  listChecklistItems(filters?: {
    shift?: ShiftType;
    station?: Station;
  }): Promise<ChecklistItem[]>;
  saveChecklistItem(input: ChecklistItemInput): Promise<ChecklistItem>;
  deleteChecklistItem(id: string): Promise<void>;

  // Checklist runs (daily state keyed by local date + shift)
  getChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRunResolution>;
  saveChecklistRun(run: ChecklistRun): Promise<ChecklistRun>;
  resetChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRun>;
  resetAllDailyChecklists(now?: Date): Promise<Record<ShiftType, ChecklistRun>>;

  // Kitchen manual / recipes & preps
  listRecipes(category?: KitchenCategory): Promise<RecipeOrPrep[]>;
  getRecipeBySlug(slug: string): Promise<RecipeOrPrep | null>;
  saveRecipe(input: RecipeOrPrepInput): Promise<RecipeOrPrep>;
  deleteRecipe(id: string): Promise<void>;

  // Espresso calibration spec
  getCalibrationSpec(): Promise<EspressoCalibrationSpec>;
  saveCalibrationSpec(
    input: EspressoCalibrationSpecInput,
  ): Promise<EspressoCalibrationSpec>;

  // Full snapshot helper (useful for /admin hydration and seeding)
  getSnapshot(now?: Date): Promise<OpsDataSnapshot>;
}
