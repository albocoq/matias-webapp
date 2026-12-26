export type ShiftType = "apertura" | "cierre";

export type Station = "barra" | "cocina";

export type KitchenCategory =
  | "recetas-y-emplatado"
  | "mise-en-place"
  | "elaboraciones"
  | "limpieza-y-procedimientos";

export type RecipeCategory = KitchenCategory | "barra";

export type LocalDateKey = `${number}-${number}-${number}`;

export type ChecklistSessionKey = `${LocalDateKey}::${ShiftType}`;

export interface HomeModule {
  id: "apertura" | "cierre" | "manual-barista" | "cocina";
  title: string;
  description: string;
  href: string;
}

export interface StationMeta {
  id: Station;
  label: string;
}

export interface KitchenCategoryMeta {
  id: KitchenCategory;
  label: string;
  description: string;
}

export interface ChecklistItem {
  id: string;
  shift: ShiftType;
  station: Station;
  title: string;
  notes?: string;
  order: number;
  required: boolean;
}

export interface ChecklistStationState {
  revision?: string;
  responsibleName: string;
  checkedItemIds: string[];
  finalizedAt: string | null;
}

export interface ChecklistRun {
  sessionKey: ChecklistSessionKey;
  dateKey: LocalDateKey;
  shift: ShiftType;
  stations: Record<Station, ChecklistStationState>;
  updatedAt: string;
}

export interface ChecklistRunResolution {
  run: ChecklistRun;
  wasReset: boolean;
}

export interface ChecklistView extends ChecklistRunResolution {
  items: ChecklistItem[];
  staffNames: string[];
}

export interface RecipeMedia {
  url: string | null;
  alt: string;
  caption?: string;
}

export interface RecipeIngredient {
  id: string;
  name: string;
  quantity: string;
  unit: string;
}

export interface RecipeStatusNote {
  label: string;
  body: string;
  updatedAt: string;
}

export interface RecipeOrPrep {
  id: string;
  slug: string;
  title: string;
  category: RecipeCategory;
  summary: string;
  media: RecipeMedia;
  ingredients: RecipeIngredient[];
  steps: string[];
  statusNote: RecipeStatusNote;
  updatedAt: string;
}

export type EspressoMetricKey = "dose" | "yield" | "time" | "temperature";

export interface EspressoMetric {
  key: EspressoMetricKey;
  label: string;
  target: string;
  unit: string;
  tolerance?: string;
}

export interface EspressoCalibrationSpec {
  id: string;
  name: string;
  coffeeOrigin: string;
  ratio: string;
  metrics: [EspressoMetric, EspressoMetric, EspressoMetric, EspressoMetric];
  workflowSteps: string[];
  notes: string;
  updatedAt: string;
}

export interface HomeStationProgress {
  done: number;
  total: number;
  finalized: boolean;
}

export interface HomeShiftProgress {
  done: number;
  total: number;
  nextTitle: string | null;
  stations: Record<Station, HomeStationProgress>;
}

export interface HomeSummary {
  apertura: HomeShiftProgress;
  cierre: HomeShiftProgress;
  calibration: {
    ratio: string;
    metrics: Pick<EspressoMetric, "key" | "target" | "unit">[];
  } | null;
  kitchenRecipeCount: number;
}

export interface OpsDataSnapshot {
  staffNames: string[];
  checklistItems: ChecklistItem[];
  recipes: RecipeOrPrep[];
  calibrationSpec: EspressoCalibrationSpec;
  checklistRuns: Record<ShiftType, ChecklistRun>;
}

export type ChecklistItemInput = Omit<ChecklistItem, "id"> & { id?: string; expected?: ChecklistItem; creationId?: string };

export type RecipeOrPrepInput = Omit<RecipeOrPrep, "id" | "updatedAt"> & {
  id?: string;
  expectedUpdatedAt?: string;
  creationId?: string;
};

export type EspressoCalibrationSpecInput = Omit<
  EspressoCalibrationSpec,
  "updatedAt"
> & { expectedUpdatedAt?: string };

export interface AdminAuthStatus {
  authenticated: boolean;
}

export type HistoryChange =
  | { kind: "staff"; before: string | null; after: string | null }
  | { kind: "item"; before: ChecklistItem | null; after: ChecklistItem | null }
  | { kind: "recipe"; before: RecipeOrPrep | null; after: RecipeOrPrep | null }
  | { kind: "calibration"; before: EspressoCalibrationSpec; after: EspressoCalibrationSpec }
  | {
      kind: "service" | "reset" | "rollover";
      shift: ShiftType;
      day: LocalDateKey;
      station: Station;
      before: ChecklistStationState;
      after: ChecklistStationState;
      tasks: Pick<ChecklistItem, "id" | "title">[];
    };

export type HistoryEntry = HistoryChange & { at: string };
