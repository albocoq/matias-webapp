"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ChecklistIcon,
  GaugeIcon,
  LockIcon,
  LockOpenIcon,
  MenuBookIcon,
  RestartIcon,
} from "@/components/stitch/Icons";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { KITCHEN_CATEGORIES, SHIFT_LABELS, STATIONS } from "@/data/seed";
import { getOpsRepository } from "@/lib/repositories";
import type {
  ChecklistItem,
  EspressoCalibrationSpec,
  KitchenCategory,
  OpsDataSnapshot,
  RecipeOrPrep,
  ShiftType,
  Station,
} from "@/types/ops";

type AdminTab = "checklists" | "recetas" | "calibracion" | "reset";

function parseIngredientsText(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name = "", quantity = "", unit = ""] = line
        .split("|")
        .map((part) => part.trim());
      return { id: `ing-${Date.now()}-${index}`, name, quantity, unit };
    });
}

function formatIngredientsText(recipe: RecipeOrPrep): string {
  return recipe.ingredients
    .map((ing) => `${ing.name} | ${ing.quantity} | ${ing.unit}`)
    .join("\n");
}

function parseLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

const INPUT_CLASS =
  "w-full min-h-[48px] px-4 py-2 rounded-[12px] border border-outline/90 bg-surface-low text-on-surface font-body text-body-md placeholder:text-on-surface-variant/65 shadow-[inset_0_1px_2px_rgba(26,24,22,0.04)] transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-tertiary/25";

const TEXTAREA_CLASS =
  "w-full px-4 py-2.5 rounded-[12px] border border-outline/90 bg-surface-low text-on-surface font-body text-body-md placeholder:text-on-surface-variant/65 shadow-[inset_0_1px_2px_rgba(26,24,22,0.04)] transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-tertiary/25";

const LABEL_CLASS = "font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-on-surface-variant";

export function AdminClient() {
  const repo = useMemo(() => getOpsRepository(), []);

  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("checklists");
  const [checklistShiftFilter, setChecklistShiftFilter] = useState<
    ShiftType | "all"
  >("all");
  const [snapshot, setSnapshot] = useState<OpsDataSnapshot | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Checklist form state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemShift, setItemShift] = useState<ShiftType>("apertura");
  const [itemStation, setItemStation] = useState<Station>("barra");
  const [itemTitle, setItemTitle] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [itemOrder, setItemOrder] = useState(1);
  const [itemRequired, setItemRequired] = useState(true);

  // Recipe form state
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeSlug, setRecipeSlug] = useState("");
  const [recipeTitle, setRecipeTitle] = useState("");
  const [recipeCategory, setRecipeCategory] = useState<KitchenCategory>(
    "recetas-y-emplatado",
  );
  const [recipeSummary, setRecipeSummary] = useState("");
  const [recipeMediaUrl, setRecipeMediaUrl] = useState("");
  const [recipeMediaAlt, setRecipeMediaAlt] = useState("");
  const [recipeIngredientsText, setRecipeIngredientsText] = useState("");
  const [recipeStepsText, setRecipeStepsText] = useState("");
  const [recipeStatusLabel, setRecipeStatusLabel] = useState("Vigente");
  const [recipeStatusBody, setRecipeStatusBody] = useState("");

  // Calibration form state
  const [calForm, setCalForm] = useState<EspressoCalibrationSpec | null>(null);
  const [calStepsText, setCalStepsText] = useState("");

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const data = await repo.getSnapshot();
      setSnapshot(data);
      setCalForm(data.calibrationSpec);
      setCalStepsText(data.calibrationSpec.workflowSteps.join("\n"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar datos.");
    }
  }, [repo]);

  useEffect(() => {
    fetch("/api/admin/auth", { method: "GET" })
      .then((res) => res.json() as Promise<{ authenticated?: boolean }>)
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
      })
      .catch(() => {
        setAuthenticated(false);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadData();
    }
  }, [authenticated, loadData]);

  const handleUnlock = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!passcode.trim()) return;
    setAuthError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setAuthError(body.error || "Código incorrecto.");
      return;
    }
    setPasscode("");
    setAuthenticated(true);
  };

  const handleLock = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setSnapshot(null);
    setFeedback(null);
  };

  const appendDigit = (digit: string) => {
    setAuthError(null);
    setPasscode((prev) => (prev.length < 12 ? prev + digit : prev));
  };

  const resetChecklistForm = () => {
    setEditingItemId(null);
    setItemTitle("");
    setItemNotes("");
    setItemOrder(1);
    setItemRequired(true);
  };

  const startEditChecklistItem = (item: ChecklistItem) => {
    setEditingItemId(item.id);
    setItemShift(item.shift);
    setItemStation(item.station);
    setItemTitle(item.title);
    setItemNotes(item.notes ?? "");
    setItemOrder(item.order);
    setItemRequired(item.required);
  };

  const handleSaveChecklistItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!itemTitle.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      await repo.saveChecklistItem({
        id: editingItemId ?? undefined,
        shift: itemShift,
        station: itemStation,
        title: itemTitle,
        notes: itemNotes,
        order: Number(itemOrder) || 1,
        required: itemRequired,
      });
      resetChecklistForm();
      await loadData();
      setFeedback("Tarea guardada.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la tarea.",
      );
    }
  };

  const handleDeleteChecklistItem = async (id: string) => {
    setError(null);
    setFeedback(null);
    try {
      await repo.deleteChecklistItem(id);
      if (editingItemId === id) resetChecklistForm();
      await loadData();
      setFeedback("Tarea eliminada.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar la tarea.",
      );
    }
  };

  const resetRecipeForm = () => {
    setEditingRecipeId(null);
    setRecipeSlug("");
    setRecipeTitle("");
    setRecipeCategory("recetas-y-emplatado");
    setRecipeSummary("");
    setRecipeMediaUrl("");
    setRecipeMediaAlt("");
    setRecipeIngredientsText("");
    setRecipeStepsText("");
    setRecipeStatusLabel("Vigente");
    setRecipeStatusBody("");
  };

  const startEditRecipe = (recipe: RecipeOrPrep) => {
    setEditingRecipeId(recipe.id);
    setRecipeSlug(recipe.slug);
    setRecipeTitle(recipe.title);
    setRecipeCategory(recipe.category);
    setRecipeSummary(recipe.summary);
    setRecipeMediaUrl(recipe.media.url ?? "");
    setRecipeMediaAlt(recipe.media.alt);
    setRecipeIngredientsText(formatIngredientsText(recipe));
    setRecipeStepsText(recipe.steps.join("\n"));
    setRecipeStatusLabel(recipe.statusNote.label);
    setRecipeStatusBody(recipe.statusNote.body);
  };

  const handleSaveRecipe = async (event: FormEvent) => {
    event.preventDefault();
    if (!recipeTitle.trim() || !recipeSlug.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      await repo.saveRecipe({
        id: editingRecipeId ?? undefined,
        slug: recipeSlug,
        title: recipeTitle,
        category: recipeCategory,
        summary: recipeSummary,
        media: {
          url: recipeMediaUrl.trim() || null,
          alt: recipeMediaAlt.trim() || recipeTitle.trim(),
        },
        ingredients: parseIngredientsText(recipeIngredientsText),
        steps: parseLines(recipeStepsText),
        statusNote: {
          label: recipeStatusLabel.trim() || "Vigente",
          body: recipeStatusBody.trim(),
          updatedAt: new Date().toISOString(),
        },
      });
      resetRecipeForm();
      await loadData();
      setFeedback("Ficha guardada.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la ficha.",
      );
    }
  };

  const handleDeleteRecipe = async (id: string) => {
    setError(null);
    setFeedback(null);
    try {
      await repo.deleteRecipe(id);
      if (editingRecipeId === id) resetRecipeForm();
      await loadData();
      setFeedback("Ficha eliminada.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar la ficha.",
      );
    }
  };

  const handleSaveCalibration = async (event: FormEvent) => {
    event.preventDefault();
    if (!calForm) return;
    setError(null);
    setFeedback(null);
    try {
      await repo.saveCalibrationSpec({
        id: calForm.id,
        name: calForm.name,
        coffeeOrigin: calForm.coffeeOrigin,
        ratio: calForm.ratio,
        metrics: calForm.metrics,
        workflowSteps: parseLines(calStepsText),
        notes: calForm.notes,
      });
      await loadData();
      setFeedback("Calibración actualizada.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar la calibración.",
      );
    }
  };

  const updateMetricField = (
    index: number,
    field: "label" | "target" | "unit" | "tolerance",
    value: string,
  ) => {
    setCalForm((prev) => {
      if (!prev) return prev;
      const metrics = [...prev.metrics] as EspressoCalibrationSpec["metrics"];
      const current = metrics[index];
      if (!current) return prev;
      metrics[index] = { ...current, [field]: value };
      return { ...prev, metrics };
    });
  };

  const handleManualReset = async (target: ShiftType | "all") => {
    setError(null);
    setFeedback(null);
    try {
      if (target === "all") {
        await repo.resetAllDailyChecklists();
        setFeedback("Checklists diarios de Apertura y Cierre reiniciados.");
      } else {
        await repo.resetChecklistRun(target);
        setFeedback(`Checklist diario de ${SHIFT_LABELS[target]} reiniciado.`);
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reiniciar.");
    }
  };

  if (!authChecked) {
    return (
      <div
        data-route="admin"
        className="min-h-screen flex flex-col silvestre-canvas"
      >
        <AppTopBarSlot title="Administración" backHref="/" />
        <main className="relative z-10 flex-1 flex items-center justify-center p-6 font-body text-body-lg text-on-surface-variant">
          Verificando acceso...
        </main>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div
        data-route="admin"
        data-auth="locked"
        className="min-h-screen flex flex-col silvestre-canvas"
      >
        <AppTopBarSlot title="Administración" backHref="/" />
        <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto p-6 flex items-center justify-center">
          <section
            data-slot="admin-passcode-gate"
            className="silvestre-enter silvestre-card-light w-full max-w-[380px] rounded-[22px] border border-outline-variant/90 p-7 flex flex-col gap-6"
          >
            <div className="text-center">
              <span className="w-16 h-16 rounded-full bg-gradient-to-br from-roast to-espresso border border-roast/80 text-caramel shadow-[0_10px_24px_-10px_rgba(26,24,22,0.55)] inline-flex items-center justify-center mb-3.5">
                <LockIcon className="w-7 h-7" />
              </span>
              <span className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-tertiary">
                Silvestre · Control
              </span>
              <h1 className="font-headline font-semibold text-[1.95rem] leading-tight text-on-surface tracking-[-0.02em] mt-1">
                Acceso encargado
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Ingresa el PIN o código de acceso
              </p>
            </div>

            <form onSubmit={handleUnlock} className="flex flex-col gap-4">
              <label htmlFor="admin-passcode" className="sr-only">
                PIN / Código de acceso
              </label>

              {/* Visual PIN dots above accessible input */}
              <div className="relative rounded-[14px] border border-outline bg-surface px-4 min-h-[58px] flex items-center justify-center shadow-[inset_0_2px_4px_rgba(26,24,22,0.06)] focus-within:border-primary focus-within:ring-2 focus-within:ring-tertiary/25">
                <div
                  aria-hidden="true"
                  className="flex items-center justify-center gap-3 pointer-events-none"
                >
                  {[0, 1, 2, 3].map((slot) => {
                    const filled = slot < passcode.length;
                    return (
                      <span
                        key={slot}
                        className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                          filled
                            ? "bg-espresso scale-110"
                            : "bg-transparent border-2 border-outline"
                        }`}
                      />
                    );
                  })}
                  {passcode.length > 4 ? (
                    <span className="font-mono text-[0.72rem] text-tertiary font-semibold tabular-nums ml-1">
                      +{passcode.length - 4}
                    </span>
                  ) : null}
                </div>
                <input
                  id="admin-passcode"
                  type="password"
                  inputMode="numeric"
                  value={passcode}
                  onChange={(event) => {
                    setAuthError(null);
                    setPasscode(event.target.value);
                  }}
                  placeholder="••••"
                  required
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => appendDigit(digit)}
                    className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-low hover:bg-surface-container/80 hover:border-tertiary/50 shadow-[0_2px_6px_-4px_rgba(26,24,22,0.2)] font-mono font-semibold text-[1.2rem] text-on-surface transition-all duration-150 active:scale-[0.96]"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setPasscode("");
                  }}
                  className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-container/80 hover:bg-surface-high font-body text-label-lg text-on-surface-variant hover:text-on-surface transition-all duration-150 active:scale-[0.96]"
                >
                  Borrar
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit("0")}
                  className="min-h-[54px] rounded-[12px] border border-outline-variant/90 bg-surface-low hover:bg-surface-container/80 hover:border-tertiary/50 shadow-[0_2px_6px_-4px_rgba(26,24,22,0.2)] font-mono font-semibold text-[1.2rem] text-on-surface transition-all duration-150 active:scale-[0.96]"
                >
                  0
                </button>
                <button
                  type="submit"
                  className="min-h-[54px] rounded-[12px] silvestre-card-espresso border border-roast text-on-primary font-body font-semibold text-label-lg hover:border-caramel/60 transition-all duration-150 active:scale-[0.96]"
                >
                  Entrar
                </button>
              </div>
            </form>

            {authError ? (
              <p
                role="alert"
                className="text-center rounded-[12px] bg-error/10 border border-error/30 px-3 py-2 font-body text-body-md text-error"
              >
                {authError}
              </p>
            ) : null}
          </section>
        </main>
      </div>
    );
  }

  const filteredChecklistItems = snapshot
    ? checklistShiftFilter === "all"
      ? snapshot.checklistItems
      : snapshot.checklistItems.filter(
          (item) => item.shift === checklistShiftFilter,
        )
    : [];

  return (
    <div
      data-route="admin"
      data-auth="unlocked"
      className="min-h-screen flex flex-col silvestre-canvas"
    >
      <AppTopBarSlot
        title="Administración"
        backHref="/"
        actions={
          <button
            type="button"
            onClick={() => void handleLock()}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2 rounded-full border border-on-primary/18 bg-on-primary/[0.08] text-on-primary font-body text-label-lg transition-all duration-state-change ease-state-change hover:bg-roast hover:border-roast"
          >
            <LockOpenIcon className="w-[18px] h-[18px] text-caramel" />
            <span>Bloquear PIN</span>
          </button>
        }
      />

      <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-6 flex flex-col gap-5">
        {feedback ? (
          <aside
            role="status"
            data-slot="feedback-banner"
            className="silvestre-enter rounded-[14px] border border-secondary/30 border-l-[3px] border-l-secondary bg-gradient-to-r from-secondary-container to-surface-low text-on-secondary-container px-4 py-3 font-body text-body-md font-medium shadow-[0_8px_22px_-16px_rgba(75,93,54,0.45)]"
          >
            {feedback}
          </aside>
        ) : null}

        {error ? (
          <aside
            role="alert"
            data-slot="error-banner"
            className="rounded-[14px] border border-error/30 border-l-[3px] border-l-error bg-error/10 text-error px-4 py-3 font-body text-body-md"
          >
            {error}
          </aside>
        ) : null}

        {/* Admin Section Tabs */}
        <div className="silvestre-enter flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-outline-variant/80">
          <nav
            aria-label="Secciones de administración"
            data-slot="admin-tabs"
            className="inline-flex flex-wrap rounded-full border border-outline-variant bg-surface-low p-1 gap-1 shadow-[0_6px_18px_-14px_rgba(26,24,22,0.22)]"
          >
            {(
              [
                ["checklists", "Checklists", ChecklistIcon],
                ["recetas", "Recetas", MenuBookIcon],
                ["calibracion", "Calibración", GaugeIcon],
                ["reset", "Reinicio diario", RestartIcon],
              ] as const
            ).map(([tab, label, Icon]) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTab(tab)}
                  className={`inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full font-body text-label-lg transition-all duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.98] ${
                    active
                      ? "bg-espresso text-on-primary shadow-[0_4px_12px_-4px_rgba(26,24,22,0.48)]"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/80"
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      active ? "text-caramel" : ""
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-secondary-container/90 text-on-secondary-container border border-secondary/25 font-mono text-[0.72rem]">
            <span
              className="w-2 h-2 rounded-full bg-success"
              aria-hidden="true"
            />
            Sesión activa · Encargado
          </span>
        </div>

        {!snapshot ? (
          <div className="silvestre-card-light rounded-[18px] border border-outline-variant p-8 font-body text-body-lg text-on-surface-variant">
            Cargando datos...
          </div>
        ) : activeTab === "checklists" ? (
          <section
            data-slot="admin-checklists"
            className="silvestre-enter grid grid-cols-12 gap-6 items-start"
          >
            {/* Existing items */}
            <div className="silvestre-card-light col-span-12 lg:col-span-8 rounded-[18px] border border-outline-variant/90 overflow-hidden">
              <div className="px-6 py-4 bg-surface-container/75 border-b border-outline-variant/85 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <h2 className="font-headline font-semibold text-[1.45rem] text-on-surface">
                    Tareas configuradas
                  </h2>
                  <span className="font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
                    {filteredChecklistItems.length} tareas
                  </span>
                </div>
                <div
                  aria-label="Filtrar tareas por turno"
                  className="inline-flex rounded-full border border-outline-variant bg-surface-low p-0.5 gap-0.5"
                >
                  {(
                    [
                      ["all", "Todos"],
                      ["apertura", "Apertura"],
                      ["cierre", "Cierre"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={checklistShiftFilter === value}
                      onClick={() => setChecklistShiftFilter(value)}
                      className={`min-h-[48px] px-4 rounded-full font-body text-[0.82rem] font-semibold transition-colors ${
                        checklistShiftFilter === value
                          ? "bg-espresso text-on-primary"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="divide-y divide-outline-variant/75">
                {filteredChecklistItems.map((item) => (
                  <li
                    key={item.id}
                    className={`px-6 py-3.5 min-h-[64px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors hover:bg-surface-container/40 ${
                      editingItemId === item.id
                        ? "bg-tertiary-container/45"
                        : ""
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="mt-0.5 px-2 py-0.5 rounded-full bg-surface-container font-mono text-[0.7rem] text-on-surface-variant tabular-nums shrink-0">
                        {String(item.order).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="font-body font-medium text-[0.98rem] text-on-surface leading-snug">
                          {item.title}
                        </p>
                        <div className="flex items-center flex-wrap gap-2 mt-1">
                          <span className="px-2.5 py-0.5 rounded-full bg-surface border border-outline-variant/80 font-mono text-[0.68rem] text-on-surface-variant">
                            {SHIFT_LABELS[item.shift]} · {item.station}
                          </span>
                          {item.required ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-tertiary-container/90 border border-tertiary/20 text-on-tertiary-container font-mono text-[0.66rem] uppercase tracking-[0.06em]">
                              Obligatoria
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditChecklistItem(item)}
                        className="min-h-[48px] px-4 rounded-full border border-outline-variant bg-surface-low text-on-surface font-body font-semibold text-label-sm hover:border-tertiary/60 hover:bg-surface-container transition-colors"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteChecklistItem(item.id)}
                        className="min-h-[48px] px-4 rounded-full border border-error/30 bg-surface-low text-error font-body font-semibold text-label-sm hover:bg-error/10 transition-colors"
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Form card */}
            <form
              onSubmit={handleSaveChecklistItem}
              className="silvestre-card-light col-span-12 lg:col-span-4 lg:sticky lg:top-6 rounded-[18px] border border-outline-variant/90 p-6 flex flex-col gap-4"
            >
              <h3 className="font-headline font-semibold text-[1.4rem] text-on-surface">
                {editingItemId ? "Editar tarea" : "Nueva tarea"}
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Turno</span>
                  <select
                    value={itemShift}
                    onChange={(event) =>
                      setItemShift(event.target.value as ShiftType)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="apertura">Apertura</option>
                    <option value="cierre">Cierre</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Estación</span>
                  <select
                    value={itemStation}
                    onChange={(event) =>
                      setItemStation(event.target.value as Station)
                    }
                    className={INPUT_CLASS}
                  >
                    {STATIONS.map((station) => (
                      <option key={station.id} value={station.id}>
                        {station.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>Título</span>
                <input
                  type="text"
                  value={itemTitle}
                  onChange={(event) => setItemTitle(event.target.value)}
                  placeholder="Ej. Limpiar molino auxiliar"
                  required
                  className={INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>Notas (opcional)</span>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(event) => setItemNotes(event.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Orden</span>
                  <input
                    type="number"
                    min={1}
                    value={itemOrder}
                    onChange={(event) =>
                      setItemOrder(Number(event.target.value))
                    }
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </label>

                <label className="min-h-[48px] px-3 rounded-DEFAULT border border-outline-variant bg-surface flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemRequired}
                    onChange={(event) => setItemRequired(event.target.checked)}
                    className="w-5 h-5 accent-olive"
                  />
                  <span className="font-body text-label-lg text-on-surface">
                    Obligatoria
                  </span>
                </label>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="submit"
                  className="min-h-[48px] px-5 py-2.5 rounded-full bg-secondary text-on-secondary font-body text-label-lg hover:bg-roast transition-colors duration-state-change ease-state-change"
                >
                  {editingItemId ? "Actualizar tarea" : "Añadir tarea"}
                </button>
                {editingItemId ? (
                  <button
                    type="button"
                    onClick={resetChecklistForm}
                    className="min-h-[48px] px-5 rounded-full border border-outline-variant text-on-surface font-body text-label-lg hover:bg-surface-container transition-colors duration-state-change ease-state-change"
                  >
                    Cancelar
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : activeTab === "recetas" ? (
          <section
            data-slot="admin-recipes"
            className="silvestre-enter flex flex-col gap-6"
          >
            {/* Existing recipes table */}
            <div className="silvestre-card-light rounded-[18px] border border-outline-variant/90 overflow-hidden">
              <div className="px-6 py-4 bg-surface-container/75 border-b border-outline-variant/85 flex items-center justify-between gap-4">
                <h2 className="font-headline font-semibold text-[1.45rem] text-on-surface">
                  Fichas activas
                </h2>
                <span className="font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
                  {snapshot.recipes.length} fichas
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface">
                      <th
                        scope="col"
                        className="px-5 py-3 text-on-surface-variant font-body text-label-sm uppercase tracking-wider"
                      >
                        Ficha
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-3 text-on-surface-variant font-body text-label-sm uppercase tracking-wider"
                      >
                        Categoría
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-3 text-on-surface-variant font-body text-label-sm uppercase tracking-wider"
                      >
                        Estado
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-3 text-right text-on-surface-variant font-body text-label-sm uppercase tracking-wider"
                      >
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {snapshot.recipes.map((recipe) => (
                      <tr key={recipe.id}>
                        <td className="px-5 py-3.5">
                          <div className="font-body font-semibold text-on-surface">
                            {recipe.title}
                          </div>
                          <div className="font-mono text-label-sm text-on-surface-variant">
                            {recipe.slug}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-body text-on-surface-variant">
                          {KITCHEN_CATEGORIES.find(
                            (c) => c.id === recipe.category,
                          )?.label ?? recipe.category}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-body text-label-sm">
                            {recipe.statusNote.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditRecipe(recipe)}
                              className="min-h-[48px] px-4 rounded-full border border-outline-variant font-body text-label-sm text-on-surface hover:bg-surface-container transition-colors duration-state-change ease-state-change"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecipe(recipe.id)}
                              className="min-h-[48px] px-4 rounded-full border border-error/30 font-body text-label-sm text-error hover:bg-error/10 transition-colors duration-state-change ease-state-change"
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recipe editor form */}
            <form
              onSubmit={handleSaveRecipe}
              className="silvestre-card-light rounded-[18px] border border-outline-variant/90 p-6 flex flex-col gap-4"
            >
              <h3 className="font-headline font-semibold text-[1.4rem] text-on-surface">
                {editingRecipeId ? "Editar ficha" : "Nueva ficha"}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Título</span>
                  <input
                    type="text"
                    value={recipeTitle}
                    onChange={(event) => setRecipeTitle(event.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Slug (URL)</span>
                  <input
                    type="text"
                    value={recipeSlug}
                    onChange={(event) => setRecipeSlug(event.target.value)}
                    required
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Categoría</span>
                  <select
                    value={recipeCategory}
                    onChange={(event) =>
                      setRecipeCategory(event.target.value as KitchenCategory)
                    }
                    className={INPUT_CLASS}
                  >
                    {KITCHEN_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>Resumen</span>
                <input
                  type="text"
                  value={recipeSummary}
                  onChange={(event) => setRecipeSummary(event.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>URL de imagen (opcional)</span>
                  <input
                    type="url"
                    value={recipeMediaUrl}
                    onChange={(event) => setRecipeMediaUrl(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>
                    Texto alternativo de imagen
                  </span>
                  <input
                    type="text"
                    value={recipeMediaAlt}
                    onChange={(event) => setRecipeMediaAlt(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>
                    Ingredientes (uno por línea: nombre | cantidad | unidad)
                  </span>
                  <textarea
                    rows={4}
                    value={recipeIngredientsText}
                    onChange={(event) =>
                      setRecipeIngredientsText(event.target.value)
                    }
                    className={`${TEXTAREA_CLASS} font-mono text-body-md`}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>
                    Pasos numerados (uno por línea)
                  </span>
                  <textarea
                    rows={4}
                    value={recipeStepsText}
                    onChange={(event) => setRecipeStepsText(event.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Etiqueta de estado</span>
                  <input
                    type="text"
                    value={recipeStatusLabel}
                    onChange={(event) =>
                      setRecipeStatusLabel(event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5 md:col-span-2">
                  <span className={LABEL_CLASS}>Nota de estado</span>
                  <input
                    type="text"
                    value={recipeStatusBody}
                    onChange={(event) =>
                      setRecipeStatusBody(event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                {editingRecipeId ? (
                  <button
                    type="button"
                    onClick={resetRecipeForm}
                    className="min-h-[48px] px-5 rounded-full border border-outline-variant text-on-surface font-body text-label-lg hover:bg-surface-container transition-colors duration-state-change ease-state-change"
                  >
                    Cancelar
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="min-h-[48px] px-6 rounded-full bg-primary text-on-primary font-body text-label-lg hover:bg-roast transition-colors duration-state-change ease-state-change"
                >
                  {editingRecipeId ? "Actualizar ficha" : "Añadir ficha"}
                </button>
              </div>
            </form>
          </section>
        ) : activeTab === "calibracion" && calForm ? (
          <section data-slot="admin-calibration" className="silvestre-enter">
            <form
              onSubmit={handleSaveCalibration}
              className="silvestre-card-light rounded-[18px] border border-outline-variant/90 p-6 flex flex-col gap-5"
            >
              <h2 className="font-headline font-semibold text-[1.45rem] text-on-surface">
                Especificación de calibración de espresso
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Nombre</span>
                  <input
                    type="text"
                    value={calForm.name}
                    onChange={(event) =>
                      setCalForm({ ...calForm, name: event.target.value })
                    }
                    required
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Origen / Blend</span>
                  <input
                    type="text"
                    value={calForm.coffeeOrigin}
                    onChange={(event) =>
                      setCalForm({
                        ...calForm,
                        coffeeOrigin: event.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLASS}>Ratio</span>
                  <input
                    type="text"
                    value={calForm.ratio}
                    onChange={(event) =>
                      setCalForm({ ...calForm, ratio: event.target.value })
                    }
                    required
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </label>
              </div>

              <fieldset className="rounded-md border border-outline-variant bg-surface p-4">
                <legend className="px-2 font-body text-label-lg text-on-surface">
                  Métricas de extracción (4)
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                  {calForm.metrics.map((metric, index) => (
                    <div
                      key={metric.key}
                      className="rounded-DEFAULT border border-outline-variant bg-surface-low p-4 grid grid-cols-2 gap-3"
                    >
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-label-sm text-on-surface-variant">
                          Etiqueta
                        </span>
                        <input
                          type="text"
                          value={metric.label}
                          onChange={(event) =>
                            updateMetricField(
                              index,
                              "label",
                              event.target.value,
                            )
                          }
                          className={INPUT_CLASS}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-label-sm text-on-surface-variant">
                          Objetivo
                        </span>
                        <input
                          type="text"
                          value={metric.target}
                          onChange={(event) =>
                            updateMetricField(
                              index,
                              "target",
                              event.target.value,
                            )
                          }
                          className={`${INPUT_CLASS} font-mono tabular-nums`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-label-sm text-on-surface-variant">
                          Unidad
                        </span>
                        <input
                          type="text"
                          value={metric.unit}
                          onChange={(event) =>
                            updateMetricField(index, "unit", event.target.value)
                          }
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-body text-label-sm text-on-surface-variant">
                          Tolerancia
                        </span>
                        <input
                          type="text"
                          value={metric.tolerance ?? ""}
                          onChange={(event) =>
                            updateMetricField(
                              index,
                              "tolerance",
                              event.target.value,
                            )
                          }
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </fieldset>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>
                  Pasos del flujo (uno por línea)
                </span>
                <textarea
                  rows={5}
                  value={calStepsText}
                  onChange={(event) => setCalStepsText(event.target.value)}
                  className={TEXTAREA_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLASS}>Notas</span>
                <input
                  type="text"
                  value={calForm.notes}
                  onChange={(event) =>
                    setCalForm({ ...calForm, notes: event.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[48px] px-6 rounded-full bg-primary text-on-primary font-body text-label-lg hover:bg-roast transition-colors duration-state-change ease-state-change"
                >
                  Guardar calibración
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section
            data-slot="admin-reset"
            className="silvestre-enter flex items-start"
          >
            <article className="silvestre-card-light rounded-[18px] border border-outline-variant/90 p-7 w-full max-w-2xl flex flex-col gap-6">
              <header>
                <span className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-tertiary">
                  Mantenimiento de jornada
                </span>
                <h2 className="font-headline font-semibold text-[1.6rem] text-on-surface mt-0.5">
                  Reinicio diario manual
                </h2>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  Restablece las marcas y el nombre del responsable para iniciar
                  una nueva jornada operativa.
                </p>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-[14px] border border-outline-variant/90 bg-gradient-to-br from-surface-low to-surface-container/60 p-5 shadow-[0_4px_14px_-10px_rgba(26,24,22,0.18)]">
                  <div className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-tertiary">
                    Apertura actual
                  </div>
                  <div className="font-mono font-semibold text-title-md text-on-surface mt-1.5 tabular-nums">
                    {snapshot.checklistRuns.apertura.sessionKey}
                  </div>
                  <div className="flex items-center gap-2 mt-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-low border border-outline-variant font-mono text-[0.7rem] text-on-surface-variant tabular-nums">
                      Barra:{" "}
                      {
                        snapshot.checklistRuns.apertura.stations.barra
                          .checkedItemIds.length
                      }
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-low border border-outline-variant font-mono text-[0.7rem] text-on-surface-variant tabular-nums">
                      Cocina:{" "}
                      {
                        snapshot.checklistRuns.apertura.stations.cocina
                          .checkedItemIds.length
                      }
                    </span>
                  </div>
                </div>

                <div className="silvestre-card-espresso rounded-[14px] border border-roast/90 p-5 text-on-primary">
                  <div className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-caramel">
                    Cierre actual
                  </div>
                  <div className="font-mono font-semibold text-title-md text-on-primary mt-1.5 tabular-nums">
                    {snapshot.checklistRuns.cierre.sessionKey}
                  </div>
                  <div className="flex items-center gap-2 mt-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-on-primary/[0.08] border border-on-primary/12 font-mono text-[0.7rem] text-on-primary/85 tabular-nums">
                      Barra:{" "}
                      {
                        snapshot.checklistRuns.cierre.stations.barra
                          .checkedItemIds.length
                      }
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-on-primary/[0.08] border border-on-primary/12 font-mono text-[0.7rem] text-on-primary/85 tabular-nums">
                      Cocina:{" "}
                      {
                        snapshot.checklistRuns.cierre.stations.cocina
                          .checkedItemIds.length
                      }
                    </span>
                  </div>
                </div>
              </div>

              <footer className="pt-4 border-t border-outline-variant/80 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => void handleManualReset("apertura")}
                  className="min-h-[48px] px-5 rounded-full border border-outline bg-surface-low text-on-surface font-body text-label-lg hover:bg-surface-container transition-colors duration-state-change ease-state-change"
                >
                  Reiniciar Apertura
                </button>
                <button
                  type="button"
                  onClick={() => void handleManualReset("cierre")}
                  className="min-h-[48px] px-5 rounded-full border border-outline bg-surface-low text-on-surface font-body text-label-lg hover:bg-surface-container transition-colors duration-state-change ease-state-change"
                >
                  Reiniciar Cierre
                </button>
                <button
                  type="button"
                  onClick={() => void handleManualReset("all")}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full silvestre-card-espresso border border-roast text-on-primary font-body text-label-lg hover:border-caramel/60 transition-all duration-state-change ease-state-change"
                >
                  <RestartIcon className="w-[18px] h-[18px] text-caramel" />
                  <span>Reiniciar ambos turnos</span>
                </button>
              </footer>
            </article>
          </section>
        )}
      </main>
    </div>
  );
}
