import type {
  HistoryEntry,
  HomeSummary,
  ChecklistItem,
  ChecklistItemInput,
  ChecklistRun,
  ChecklistRunResolution,
  ChecklistView,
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

  getHomeSummary(): Promise<HomeSummary>;

  listStaffNames(): Promise<string[]>;
  saveStaffMember(name: string, previousName?: string): Promise<string[]>;
  deleteStaffMember(name: string): Promise<string[]>;

  listChecklistItems(filters?: {
    shift?: ShiftType;
    station?: Station;
  }): Promise<ChecklistItem[]>;
  saveChecklistItem(input: ChecklistItemInput): Promise<ChecklistItem>;
  deleteChecklistItem(id: string, expected: ChecklistItem): Promise<void>;

  getChecklistView(shift: ShiftType): Promise<ChecklistView>;
  getChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRunResolution>;
  saveChecklistRun(run: ChecklistRun, station?: Station): Promise<ChecklistRun>;
  resetChecklistRun(shift: ShiftType, now?: Date): Promise<ChecklistRun>;
  resetAllDailyChecklists(now?: Date): Promise<Record<ShiftType, ChecklistRun>>;

  listRecipes(category?: RecipeCategory): Promise<RecipeOrPrep[]>;
  getRecipeBySlug(slug: string): Promise<RecipeOrPrep | null>;
  saveRecipe(input: RecipeOrPrepInput): Promise<RecipeOrPrep>;
  deleteRecipe(id: string, expectedUpdatedAt: string): Promise<void>;

  getCalibrationSpec(): Promise<EspressoCalibrationSpec>;
  saveCalibrationSpec(
    input: EspressoCalibrationSpecInput,
  ): Promise<EspressoCalibrationSpec>;

  listHistory(start: string, end: string, offset?: number): Promise<HistoryEntry[]>;
  getSnapshot(now?: Date): Promise<OpsDataSnapshot>;
}
