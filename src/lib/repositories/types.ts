import type {
  ChecklistItem,
  ChecklistItemInput,
  ChecklistRun,
  ChecklistRunResolution,
  EspressoCalibrationSpec,
  EspressoCalibrationSpecInput,
  RecipeCategory,
  OpsDataSnapshot,
  RecipeOrPrep,
  RecipeOrPrepInput,
  ShiftType,
  Station,
} from "@/types/ops";

export interface OpsRepository {
  readonly providerName: "local" | "supabase";

  listStaffNames(): Promise<string[]>;
  saveStaffMember(name: string, previousName?: string): Promise<string[]>;
  deleteStaffMember(name: string): Promise<string[]>;

  listChecklistItems(filters?: {
    shift?: ShiftType;
    station?: Station;
  }): Promise<ChecklistItem[]>;
  saveChecklistItem(input: ChecklistItemInput): Promise<ChecklistItem>;
  deleteChecklistItem(id: string): Promise<void>;

  getChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRunResolution>;
  saveChecklistRun(run: ChecklistRun): Promise<ChecklistRun>;
  resetChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRun>;
  resetAllDailyChecklists(now?: Date): Promise<Record<ShiftType, ChecklistRun>>;

  listRecipes(category?: RecipeCategory): Promise<RecipeOrPrep[]>;
  getRecipeBySlug(slug: string): Promise<RecipeOrPrep | null>;
  saveRecipe(input: RecipeOrPrepInput): Promise<RecipeOrPrep>;
  deleteRecipe(id: string): Promise<void>;

  getCalibrationSpec(): Promise<EspressoCalibrationSpec>;
  saveCalibrationSpec(
    input: EspressoCalibrationSpecInput,
  ): Promise<EspressoCalibrationSpec>;

  getSnapshot(now?: Date): Promise<OpsDataSnapshot>;
}
