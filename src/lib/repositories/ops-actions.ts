import type { OpsRepository } from "./types";

export type OpsAction = Exclude<keyof OpsRepository, "providerName">;

export const actionRole = {
  getHomeSummary: "staff",
  listStaffNames: "staff",
  listChecklistItems: "staff",
  getChecklistView: "staff",
  getChecklistRun: "staff",
  saveChecklistRun: "staff",
  listRecipes: "staff",
  getRecipeBySlug: "staff",
  getCalibrationSpec: "staff",
  saveStaffMember: "admin",
  deleteStaffMember: "admin",
  saveChecklistItem: "admin",
  deleteChecklistItem: "admin",
  resetChecklistRun: "admin",
  resetAllDailyChecklists: "admin",
  saveRecipe: "admin",
  deleteRecipe: "admin",
  saveCalibrationSpec: "admin",
  listHistory: "admin",
  getSnapshot: "admin",
} as const satisfies Record<OpsAction, "staff" | "admin">;
