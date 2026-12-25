import {
  BAR_RECIPES,
  SEED_CALIBRATION_SPEC,
  SEED_CHECKLIST_ITEMS,
  SEED_RECIPES,
} from "@/data/seed";
import {
  createEmptyChecklistRun,
  resolveChecklistRun,
} from "@/lib/shift-reset";
import type {
  HistoryEntry,
  HistoryChange,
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

const STORAGE_KEY = "mati_cafe_ops_v1";

interface LocalStoreState {
  version: 1 | 2;
  history?: HistoryEntry[];
  staffNames: string[];
  checklistItems: ChecklistItem[];
  recipes: RecipeOrPrep[];
  calibrationSpec: EspressoCalibrationSpec;
  checklistRuns: Record<ShiftType, ChecklistRun>;
}

let memoryStore: LocalStoreState | null = null;

// Keep legacy ties in their stored order and number each station independently.
function numberChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  const counts = new Map<string, number>();
  return [...items].sort((a, b) => a.order - b.order).map(item => {
    const group = `${item.shift}/${item.station}`;
    const order = (counts.get(group) ?? 0) + 1;
    counts.set(group, order);
    return { ...item, order };
  });
}

function createSeedStore(now: Date = new Date()): LocalStoreState {
  return {
    version: 2,
    staffNames: [],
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
      (parsed.version !== 1 && parsed.version !== 2) ||
      !Array.isArray(parsed.checklistItems) ||
      !Array.isArray(parsed.recipes) ||
      !parsed.calibrationSpec ||
      !parsed.checklistRuns
    ) {
      const seeded = createSeedStore(now);
      writeStore(seeded);
      return seeded;
    }
    parsed.checklistItems = numberChecklistItems(parsed.checklistItems);
    parsed.staffNames = Array.isArray(parsed.staffNames)
      ? parsed.staffNames.filter((name) => typeof name === "string")
      : [];
    if (parsed.version === 1) {
      const existing = parsed.recipes;
      parsed.recipes = [...existing, ...structuredClone(BAR_RECIPES.filter(
        (seed) => !existing.some((recipe) => recipe.id === seed.id || recipe.slug === seed.slug),
      ))];
      parsed.version = 2;
      writeStore(parsed as LocalStoreState);
    }
    return parsed as LocalStoreState;
  } catch {
    const seeded = createSeedStore(now);
    writeStore(seeded);
    return seeded;
  }
}

function writeStore(next: LocalStoreState, requirePersistence = false): void {
  memoryStore = next;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    if (requirePersistence) throw new Error("No se pudo guardar los cambios en el almacenamiento de esta tableta.");
  }
}

function commit(store: LocalStoreState, changes: HistoryChange[], now = new Date()) {
  const at = now.toISOString();
  const entries = changes.filter(change =>
    change.kind === "reset" || change.kind === "rollover" ||
    JSON.stringify(change.before) !== JSON.stringify(change.after)
  ).map(change => ({ ...change, at }));
  writeStore({ ...store, history: [...entries, ...(store.history ?? [])] }, true);
}

function saveRuns(store: LocalStoreState, updates: ChecklistRun[], kind: "service" | "reset" | "rollover", now: Date) {
  const checklistRuns = { ...store.checklistRuns };
  const changes: HistoryChange[] = [];
  for (const run of updates) {
    const previous = checklistRuns[run.shift];
    for (const station of ["barra", "cocina"] as const) {
      const before = previous.stations[station];
      const after = run.stations[station];
      if (kind === "service" && JSON.stringify(before) === JSON.stringify(after)) continue;
      const tasks = store.checklistItems
        .filter(item => item.shift === run.shift && item.station === station)
        .sort((a,b) => a.order - b.order).map(({ id, title }) => ({ id, title }));
      changes.push({kind, before, after, station, shift: run.shift, day: previous.dateKey, tasks});
    }
    checklistRuns[run.shift] = run;
  }
  commit({ ...store, checklistRuns }, changes, now);
}

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export class LocalOpsRepository implements OpsRepository {
  readonly providerName = "local" as const;

  async listStaffNames(): Promise<string[]> {
    return [...readStore().staffNames];
  }

  async saveStaffMember(name: string, previousName?: string): Promise<string[]> {
    const store = readStore();
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Introduce un nombre.");
    if (previousName !== undefined && !store.staffNames.includes(previousName)) {
      throw new Error("Esta persona ya no está en el equipo.");
    }
    const duplicate = store.staffNames.some((member) =>
      member !== previousName && member.localeCompare(trimmed, "es", { sensitivity: "accent" }) === 0
    );
    if (duplicate) throw new Error("Este nombre ya está en el equipo.");

    const staffNames = previousName === undefined
      ? [...store.staffNames, trimmed]
      : store.staffNames.map((member) => member === previousName ? trimmed : member);
    commit({ ...store, staffNames }, [{ kind: "staff", before: previousName ?? null, after: trimmed }]);
    return [...staffNames];
  }

  async deleteStaffMember(name: string): Promise<string[]> {
    const store = readStore();
    const staffNames = store.staffNames.filter((member) => member !== name);
    if (staffNames.length !== store.staffNames.length) commit({ ...store, staffNames }, [{ kind: "staff", before: name, after: null }]);
    return [...staffNames];
  }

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

    const remaining = numberChecklistItems(store.checklistItems.filter(item => item.id !== id));
    const sameList = (item: ChecklistItem) => item.shift === saved.shift && item.station === saved.station;
    const lastPosition = remaining.filter(sameList).length + 1;
    saved.order = Math.min(lastPosition, Math.max(1, Math.trunc(saved.order)));
    const checklistItems = remaining.map(item =>
      sameList(item) && item.order >= saved.order ? { ...item, order: item.order + 1 } : item
    );
    checklistItems.push(saved);
    commit({ ...store, checklistItems }, [{ kind: "item", before: store.checklistItems.find(item => item.id === id) ?? null, after: saved }]);
    return saved;
  }

  async deleteChecklistItem(id: string): Promise<void> {
    const store = readStore();
    const checklistItems = numberChecklistItems(store.checklistItems.filter((item) => item.id !== id));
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
    commit({ ...store, checklistItems, checklistRuns }, [{ kind: "item", before: store.checklistItems.find(item => item.id === id) ?? null, after: null }]);
  }

  async getChecklistView(shift: ShiftType) {
    const resolution = await this.getChecklistRun(shift);
    return {
      ...resolution,
      items: await this.listChecklistItems({ shift }),
      staffNames: await this.listStaffNames(),
    };
  }

  async getChecklistRun(
    shift: ShiftType,
    now: Date = new Date(),
  ): Promise<ChecklistRunResolution> {
    const store = readStore(now);
    const resolution = resolveChecklistRun(store.checklistRuns[shift], shift, now);
    if (resolution.wasReset) {
      saveRuns(store, [resolution.run], "rollover", now);
    }
    return resolution;
  }

  async saveChecklistRun(run: ChecklistRun, station?: Station): Promise<ChecklistRun> {
    const now = new Date();
    const store = readStore(now);
    const current = resolveChecklistRun(store.checklistRuns[run.shift], run.shift, now);
    if (run.sessionKey !== current.run.sessionKey || current.wasReset) {
      throw new Error("El turno ha cambiado. Vuelve a cargar el checklist.");
    }
    const next = station ? {
      ...run,
      stations: { ...current.run.stations, [station]: run.stations[station] },
    } : run;
    saveRuns(store, [next], "service", now);
    return next;
  }

  async resetChecklistRun(
    shift: ShiftType,
    now: Date = new Date(),
  ): Promise<ChecklistRun> {
    const store = readStore(now);
    const fresh = createEmptyChecklistRun(shift, now);
    saveRuns(store, [fresh], "reset", now);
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
    saveRuns(store, Object.values(checklistRuns), "reset", now);
    return checklistRuns;
  }

  async listRecipes(category?: RecipeCategory): Promise<RecipeOrPrep[]> {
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

    if (store.recipes.some((recipe) => recipe.id !== id && recipe.slug === saved.slug)) {
      throw new Error("Ya existe una ficha con ese identificador.");
    }
    const existingIndex = store.recipes.findIndex((recipe) => recipe.id === id);
    const recipes = [...store.recipes];
    if (existingIndex >= 0) {
      recipes[existingIndex] = saved;
    } else {
      recipes.push(saved);
    }

    commit({ ...store, recipes }, [{kind: "recipe", before: store.recipes[existingIndex] ?? null, after: saved}]);
    return saved;
  }

  async deleteRecipe(id: string): Promise<void> {
    const store = readStore();
    commit({ ...store, recipes: store.recipes.filter(recipe => recipe.id !== id) }, [{kind: "recipe", before: store.recipes.find(recipe => recipe.id === id) ?? null, after: null}]);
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
    commit({ ...store, calibrationSpec: saved }, [{kind: "calibration", before: store.calibrationSpec, after: saved}]);
    return saved;
  }

  async listHistory(start: string, end: string): Promise<HistoryEntry[]> {
    return (readStore().history ?? []).filter(entry => entry.at >= start && entry.at < end);
  }

  async getSnapshot(now: Date = new Date()): Promise<OpsDataSnapshot> {
    const store = readStore(now);
    const apertura = resolveChecklistRun(store.checklistRuns.apertura, "apertura", now);
    const cierre = resolveChecklistRun(store.checklistRuns.cierre, "cierre", now);

    if (apertura.wasReset || cierre.wasReset) {
      saveRuns(store, [apertura, cierre].filter(result => result.wasReset).map(result => result.run), "rollover", now);
    }

    return {
      staffNames: [...store.staffNames],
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
