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
import type { OpsRepository } from "./types";

/**
 * Supabase adapter skeleton for V1+ migration.
 *
 * Suggested tables:
 * - `checklist_items` (id, shift, station, title, notes, order, required)
 * - `checklist_runs` (session_key PK, date_key, shift, stations jsonb, updated_at)
 * - `recipes` (id, slug unique, title, category, summary, media jsonb, ingredients jsonb, steps jsonb, status_note jsonb, updated_at)
 * - `calibration_specs` (id PK, name, coffee_origin, ratio, metrics jsonb, workflow_steps jsonb, notes, updated_at)
 *
 * Install `@supabase/supabase-js` and wire the client using
 * `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
 * then set `NEXT_PUBLIC_DATA_PROVIDER=supabase`.
 */
function notConfigured(method: string): never {
  throw new Error(
    `SupabaseOpsRepository.${method} is not wired yet. Configure Supabase client and tables, or keep NEXT_PUBLIC_DATA_PROVIDER=local.`,
  );
}

export class SupabaseOpsRepository implements OpsRepository {
  readonly providerName = "supabase" as const;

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

  async listRecipes(_category?: KitchenCategory): Promise<RecipeOrPrep[]> {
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
