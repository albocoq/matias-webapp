import {
  SEED_CALIBRATION_SPEC,
  SEED_CHECKLIST_ITEMS,
  SEED_RECIPES,
} from "@/data/seed";
import {
  createEmptyChecklistRun,
  resolveChecklistRun,
} from "@/lib/shift-reset";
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

const STORAGE_KEY = "mati_cafe_ops_v1";

interface LocalStoreState {
  version: 1;
  checklistItems: ChecklistItem[];
  recipes: RecipeOrPrep[];
  calibrationSpec: EspressoCalibrationSpec;
  checklistRuns: Record<ShiftType, ChecklistRun>;
}

let memoryStore: LocalStoreState | null = null;

function createSeedStore(now: Date = new Date()): LocalStoreState {
  return {
    version: 1,
    checklistItems: structuredClone(SEED_CHECKLIST_ITEMS),
    recipes: structuredClone(SEED_RECIPES),
    calibrationSpec: structuredClone(SEED_CALIBRATION_SPEC),
    checklistRuns: {
      apertura: createEmptyChecklistRun("apertura", now),
      cierre: createEmptyChecklistRun("cierre", now),
    },
  };
}

function readStore(now: Date = new Date()): LocalStoreState {
  if (typeof window === "undefined") {
    if (!memoryStore) {
      memoryStore = createSeedStore(now);
    }
    return memoryStore;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedStore(now);
      writeStore(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.checklistItems) ||
      !Array.isArray(parsed.recipes) ||
      !parsed.calibrationSpec ||
      !parsed.checklistRuns
    ) {
      const seeded = createSeedStore(now);
      writeStore(seeded);
      return seeded;
    }
    return parsed as LocalStoreState;
  } catch {
    const seeded = createSeedStore(now);
    writeStore(seeded);
    return seeded;
  }
}

function writeStore(next: LocalStoreState): void {
  memoryStore = next;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted browser contexts.
  }
}

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export class LocalOpsRepository implements OpsRepository {
  readonly providerName = "local" as const;

  async listChecklistItems(filters?: {
    shift?: ShiftType;
    station?: Station;
  }): Promise<ChecklistItem[]> {
    const store = readStore();
    return store.checklistItems
      .filter((item) => {
        if (filters?.shift && item.shift !== filters.shift) return false;
        if (filters?.station && item.station !== filters.station) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }

  async saveChecklistItem(input: ChecklistItemInput): Promise<ChecklistItem> {
    const store = readStore();
    const id = input.id?.trim() || generateId(`${input.shift.slice(0, 2)}-${input.station}`);
    const saved: ChecklistItem = {
      id,
      shift: input.shift,
      station: input.station,
      title: input.title.trim(),
      notes: input.notes?.trim() || undefined,
      order: Number.isFinite(input.order) ? input.order : 1,
      required: Boolean(input.required),
    };

    const existingIndex = store.checklistItems.findIndex((item) => item.id === id);
    const checklistItems = [...store.checklistItems];
    if (existingIndex >= 0) {
      checklistItems[existingIndex] = saved;
    } else {
      checklistItems.push(saved);
    }

    writeStore({ ...store, checklistItems });
    return saved;
  }

  async deleteChecklistItem(id: string): Promise<void> {
    const store = readStore();
    const checklistItems = store.checklistItems.filter((item) => item.id !== id);
    const checklistRuns: Record<ShiftType, ChecklistRun> = {
      apertura: {
        ...store.checklistRuns.apertura,
        stations: {
          barra: {
            ...store.checklistRuns.apertura.stations.barra,
            checkedItemIds: store.checklistRuns.apertura.stations.barra.checkedItemIds.filter(
              (itemId) => itemId !== id,
            ),
          },
          cocina: {
            ...store.checklistRuns.apertura.stations.cocina,
            checkedItemIds: store.checklistRuns.apertura.stations.cocina.checkedItemIds.filter(
              (itemId) => itemId !== id,
            ),
          },
        },
      },
      cierre: {
        ...store.checklistRuns.cierre,
        stations: {
          barra: {
            ...store.checklistRuns.cierre.stations.barra,
            checkedItemIds: store.checklistRuns.cierre.stations.barra.checkedItemIds.filter(
              (itemId) => itemId !== id,
            ),
          },
          cocina: {
            ...store.checklistRuns.cierre.stations.cocina,
            checkedItemIds: store.checklistRuns.cierre.stations.cocina.checkedItemIds.filter(
              (itemId) => itemId !== id,
            ),
          },
        },
      },
    };
    writeStore({ ...store, checklistItems, checklistRuns });
  }

  async getChecklistRun(
    shift: ShiftType,
    now: Date = new Date(),
  ): Promise<ChecklistRunResolution> {
    const store = readStore(now);
    const resolution = resolveChecklistRun(store.checklistRuns[shift], shift, now);
    if (resolution.wasReset) {
      writeStore({
        ...store,
        checklistRuns: {
          ...store.checklistRuns,
          [shift]: resolution.run,
        },
      });
    }
    return resolution;
  }

  async saveChecklistRun(run: ChecklistRun): Promise<ChecklistRun> {
    const store = readStore();
    writeStore({
      ...store,
      checklistRuns: {
        ...store.checklistRuns,
        [run.shift]: run,
      },
    });
    return run;
  }

  async resetChecklistRun(
    shift: ShiftType,
    now: Date = new Date(),
  ): Promise<ChecklistRun> {
    const store = readStore(now);
    const fresh = createEmptyChecklistRun(shift, now);
    writeStore({
      ...store,
      checklistRuns: {
        ...store.checklistRuns,
        [shift]: fresh,
      },
    });
    return fresh;
  }

  async resetAllDailyChecklists(
    now: Date = new Date(),
  ): Promise<Record<ShiftType, ChecklistRun>> {
    const store = readStore(now);
    const checklistRuns: Record<ShiftType, ChecklistRun> = {
      apertura: createEmptyChecklistRun("apertura", now),
      cierre: createEmptyChecklistRun("cierre", now),
    };
    writeStore({ ...store, checklistRuns });
    return checklistRuns;
  }

  async listRecipes(category?: KitchenCategory): Promise<RecipeOrPrep[]> {
    const store = readStore();
    return store.recipes
      .filter((recipe) => !category || recipe.category === category)
      .sort((a, b) => a.title.localeCompare(b.title, "es"));
  }

  async getRecipeBySlug(slug: string): Promise<RecipeOrPrep | null> {
    const store = readStore();
    return store.recipes.find((recipe) => recipe.slug === slug) ?? null;
  }

  async saveRecipe(input: RecipeOrPrepInput): Promise<RecipeOrPrep> {
    const store = readStore();
    const nowIso = new Date().toISOString();
    const id = input.id?.trim() || generateId("rec");
    const saved: RecipeOrPrep = {
      ...input,
      id,
      slug: input.slug.trim(),
      title: input.title.trim(),
      summary: input.summary.trim(),
      statusNote: {
        ...input.statusNote,
        updatedAt: input.statusNote.updatedAt || nowIso,
      },
      updatedAt: nowIso,
    };

    const existingIndex = store.recipes.findIndex((recipe) => recipe.id === id);
    const recipes = [...store.recipes];
    if (existingIndex >= 0) {
      recipes[existingIndex] = saved;
    } else {
      recipes.push(saved);
    }

    writeStore({ ...store, recipes });
    return saved;
  }

  async deleteRecipe(id: string): Promise<void> {
    const store = readStore();
    writeStore({
      ...store,
      recipes: store.recipes.filter((recipe) => recipe.id !== id),
    });
  }

  async getCalibrationSpec(): Promise<EspressoCalibrationSpec> {
    const store = readStore();
    return store.calibrationSpec;
  }

  async saveCalibrationSpec(
    input: EspressoCalibrationSpecInput,
  ): Promise<EspressoCalibrationSpec> {
    const store = readStore();
    const saved: EspressoCalibrationSpec = {
      ...input,
      updatedAt: new Date().toISOString(),
    };
    writeStore({ ...store, calibrationSpec: saved });
    return saved;
  }

  async getSnapshot(now: Date = new Date()): Promise<OpsDataSnapshot> {
    const store = readStore(now);
    const apertura = resolveChecklistRun(store.checklistRuns.apertura, "apertura", now);
    const cierre = resolveChecklistRun(store.checklistRuns.cierre, "cierre", now);

    if (apertura.wasReset || cierre.wasReset) {
      writeStore({
        ...store,
        checklistRuns: {
          apertura: apertura.run,
          cierre: cierre.run,
        },
      });
    }

    return {
      checklistItems: [...store.checklistItems].sort((a, b) => a.order - b.order),
      recipes: [...store.recipes].sort((a, b) => a.title.localeCompare(b.title, "es")),
      calibrationSpec: store.calibrationSpec,
      checklistRuns: {
        apertura: apertura.run,
        cierre: cierre.run,
      },
    };
  }
}
