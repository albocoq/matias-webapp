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
import type { OpsRepository } from "./types";


function notConfigured(method: string): never {
  throw new Error(
    `SupabaseOpsRepository.${method} is not wired yet. Configure Supabase client and tables, or keep NEXT_PUBLIC_DATA_PROVIDER=local.`,
  );
}

export class SupabaseOpsRepository implements OpsRepository {
  readonly providerName = "supabase" as const;

  async listStaffNames(): Promise<string[]> {
    return notConfigured("listStaffNames");
  }

  async saveStaffMember(_name: string, _previousName?: string): Promise<string[]> {
    return notConfigured("saveStaffMember");
  }

  async deleteStaffMember(_name: string): Promise<string[]> {
    return notConfigured("deleteStaffMember");
  }

  async listChecklistItems(_filters?: {
    shift?: ShiftType;
    station?: Station;
  }): Promise<ChecklistItem[]> {
    return notConfigured("listChecklistItems");
  }

  async saveChecklistItem(_input: ChecklistItemInput): Promise<ChecklistItem> {
    return notConfigured("saveChecklistItem");
  }

  async deleteChecklistItem(_id: string): Promise<void> {
    return notConfigured("deleteChecklistItem");
  }

  async getChecklistRun(
    _shift: ShiftType,
    _now?: Date,
  ): Promise<ChecklistRunResolution> {
    return notConfigured("getChecklistRun");
  }

  async saveChecklistRun(_run: ChecklistRun): Promise<ChecklistRun> {
    return notConfigured("saveChecklistRun");
  }

  async resetChecklistRun(
    _shift: ShiftType,
    _now?: Date,
  ): Promise<ChecklistRun> {
    return notConfigured("resetChecklistRun");
  }

  async resetAllDailyChecklists(
    _now?: Date,
  ): Promise<Record<ShiftType, ChecklistRun>> {
    return notConfigured("resetAllDailyChecklists");
  }

  async listRecipes(_category?: RecipeCategory): Promise<RecipeOrPrep[]> {
    return notConfigured("listRecipes");
  }

  async getRecipeBySlug(_slug: string): Promise<RecipeOrPrep | null> {
    return notConfigured("getRecipeBySlug");
  }

  async saveRecipe(_input: RecipeOrPrepInput): Promise<RecipeOrPrep> {
    return notConfigured("saveRecipe");
  }

  async deleteRecipe(_id: string): Promise<void> {
    return notConfigured("deleteRecipe");
  }

  async getCalibrationSpec(): Promise<EspressoCalibrationSpec> {
    return notConfigured("getCalibrationSpec");
  }

  async saveCalibrationSpec(
    _input: EspressoCalibrationSpecInput,
  ): Promise<EspressoCalibrationSpec> {
    return notConfigured("saveCalibrationSpec");
  }

  async getSnapshot(_now?: Date): Promise<OpsDataSnapshot> {
    return notConfigured("getSnapshot");
  }
}
