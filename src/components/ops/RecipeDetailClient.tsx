"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowBackIcon, CheckIcon } from "@/components/stitch/Icons";
import {
  AppTopBarSlot,
  MediaSlot,
  StatusNoteSlot,
} from "@/components/stitch/ShellSlots";
import { KITCHEN_CATEGORIES } from "@/lib/ops-catalog";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import type { RecipeCategory, RecipeOrPrep } from "@/types/ops";

const CATEGORY_FALLBACK_IMAGE: Record<RecipeCategory, string> = {
  barra: "/images/espresso_extraction.jpg",
  "recetas-y-emplatado": "/images/avocado_toast.jpg",
  "mise-en-place": "/images/mise_en_place.jpg",
  elaboraciones: "/images/elaboraciones.jpg",
  "limpieza-y-procedimientos": "/images/limpieza_cocina.jpg",
};

export interface RecipeDetailClientProps {
  slug: string;
}

export function RecipeDetailClient({ slug }: RecipeDetailClientProps) {
  const repo = useMemo(() => getOpsRepository(), []);
  const [recipe, setRecipe] = useState<RecipeOrPrep | null>(null);
  const lastSteps = useRef<string | null>(null);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setDoneSteps(new Set());
    lastSteps.current = null;
    const stop = refreshOps(() => repo
      .getRecipeBySlug(slug)
      .then((found) => {
        if (!active) return;
        setError(null);
        const steps = JSON.stringify(found?.steps ?? []);
        if (lastSteps.current !== steps) {
          setDoneSteps(new Set());
          lastSteps.current = steps;
        }
        setRecipe(found);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Error al cargar la ficha.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      }));
    return () => {
      active = false;
      stop();
    };
  }, [repo, slug]);

  const toggleStep = (index: number) => {
    setDoneSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const categoryLabel = recipe
    ? KITCHEN_CATEGORIES.find((cat) => cat.id === recipe.category)?.label ??
      "Recetas de barra"
    : "Recetario";

  return (
    <div
      data-route="receta-detail"
      data-slug={slug}
      className="min-h-screen flex flex-col silvestre-canvas"
    >
      <AppTopBarSlot
        title={categoryLabel}
        backHref={
          recipe?.category === "barra"
            ? "/manual/barra"
            : recipe
              ? `/manual/cocina?categoria=${recipe.category}`
              : "/manual/cocina"
        }
        backLabel="Volver"
      />

      <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-4 flex flex-col gap-3">
        {error ? (
          <aside
            role="alert"
            data-slot="error-banner"
            className="rounded-[14px] border border-error/30 border-l-[3px] border-l-error bg-error/10 text-error px-4 py-3 font-body text-body-md"
          >
            {error}
          </aside>
        ) : null}

        {loading ? (
          <div className="silvestre-card-light flex-1 rounded-[18px] border border-outline-variant p-8 flex items-center justify-center font-body text-body-lg text-on-surface-variant">
            Cargando ficha...
          </div>
        ) : !recipe && error ? (
          <p role="status">Se volverá a intentar al recuperar la conexión.</p>
        ) : !recipe ? (
          <section
            data-slot="recipe-not-found"
            className="silvestre-enter silvestre-card-light rounded-[18px] border border-outline-variant p-8 max-w-xl mx-auto my-auto flex flex-col items-start gap-4"
          >
            <h1 className="font-headline font-semibold text-headline-lg text-on-surface">
              Ficha no encontrada
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant">
              No existe una receta o preparación con el identificador{" "}
              <span className="font-mono">&ldquo;{slug}&rdquo;</span>.
            </p>
            <Link
              href="/manual/cocina"
              className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-espresso text-on-primary font-body text-label-lg hover:bg-roast transition-colors duration-state-change ease-state-change"
            >
              <ArrowBackIcon className="w-[18px] h-[18px]" />
              <span>Volver al manual de cocina</span>
            </Link>
          </section>
        ) : (
          <article
            data-slot="recipe-detail"
            className="flex-1 flex flex-col gap-3"
          >
            <header className="silvestre-enter flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-outline-variant/80">
              <div className="min-w-0 flex-1 basis-[420px]">
                <div className="flex items-center flex-wrap gap-2.5 mb-1">
                  <span className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-tertiary">
                    {categoryLabel}
                  </span>
                  <span
                    className="w-1 h-1 rounded-full bg-caramel"
                    aria-hidden="true"
                  />
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary-container/90 border border-secondary/20 text-on-secondary-container font-mono text-[0.68rem] uppercase tracking-[0.1em]">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-secondary"
                      aria-hidden="true"
                    />
                    Ficha técnica
                  </span>
                </div>
                <h1 className="font-headline font-semibold text-[2rem] leading-[1.06] text-on-surface tracking-[-0.025em]">
                  {recipe.title}
                </h1>
                <p className="font-body text-title-md text-on-surface-variant mt-1.5 max-w-2xl">
                  {recipe.summary}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 shrink-0">
                <span className="px-3.5 py-1.5 rounded-full bg-surface-low/90 border border-outline-variant font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
                  {recipe.ingredients.length}{" "}
                  {recipe.ingredients.length === 1
                    ? "ingrediente"
                    : "ingredientes"}
                </span>
                <span className="px-3.5 py-1.5 rounded-full bg-surface-low/90 border border-outline-variant font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
                  {recipe.steps.length}{" "}
                  {recipe.steps.length === 1 ? "paso" : "pasos"}
                </span>
              </div>
            </header>

            <div className="grid grid-cols-12 gap-4 flex-1 items-start">
              <div
                style={{ animationDelay: "60ms" }}
                className="silvestre-enter col-span-12 md:col-span-5 flex flex-col gap-3"
              >
                <div className="min-h-[150px]">
                  <MediaSlot
                    media={recipe.media}
                    badge={categoryLabel}
                    fallbackImageUrl={CATEGORY_FALLBACK_IMAGE[recipe.category]}
                  />
                </div>
                <section
                  aria-label="Ingredientes y medidas"
                  data-slot="recipe-ingredients"
                  style={{ animationDelay: "110ms" }}
                  className="silvestre-enter silvestre-card-light w-full rounded-[18px] border border-outline-variant/90 overflow-hidden"
                >
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="bg-surface-container/75 border-b border-outline-variant/85">
                        <th scope="col" className="px-3 py-2">
                          <span className="font-headline font-semibold text-[1.2rem] text-on-surface tracking-[-0.01em]">
                            Ingredientes y medidas
                          </span>
                        </th>
                        <th scope="col" className="px-3 py-1.5 text-right">
                          <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-on-surface-variant">
                            Medida estándar
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/70">
                      {recipe.ingredients.map((ingredient) => (
                        <tr
                          key={ingredient.id}
                          className="transition-colors hover:bg-surface-container/35"
                        >
                          <td className="px-3 py-1.5 font-body font-medium text-[0.98rem] text-on-surface w-3/5">
                            {ingredient.name}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <span className="inline-block px-3.5 py-1 rounded-full bg-surface border border-outline-variant/90 font-mono text-[0.76rem] font-semibold text-on-surface tabular-nums">
                              {ingredient.quantity} {ingredient.unit}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>

              <div className="col-span-12 md:col-span-7 flex flex-col gap-3">
                <section
                  aria-label="Pasos numerados"
                  data-slot="recipe-steps"
                  style={{ animationDelay: "160ms" }}
                  className="silvestre-enter silvestre-card-light rounded-[18px] border border-outline-variant/90 overflow-hidden"
                >
                  <header className="px-4 py-2 bg-surface-container/75 border-b border-outline-variant/85 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-headline font-semibold text-[1.2rem] text-on-surface tracking-[-0.01em]">
                      Procedimiento
                    </h2>
                    <div className="flex items-center gap-2.5">
                      {doneSteps.size > 0 ? (
                        <button
                          type="button"
                          onClick={() => setDoneSteps(new Set())}
                          className="min-h-[48px] px-4 rounded-full bg-surface-low border border-outline-variant font-mono text-[0.68rem] uppercase tracking-[0.08em] text-on-surface-variant hover:text-on-surface transition-colors"
                        >
                          Reiniciar
                        </button>
                      ) : null}
                      <span className="font-mono text-[0.7rem] uppercase tracking-[0.12em] text-on-surface-variant tabular-nums">
                        {doneSteps.size > 0
                          ? `${doneSteps.size}/${recipe.steps.length} listos`
                          : "Toca para marcar"}
                      </span>
                    </div>
                  </header>
                  <ol className="divide-y divide-outline-variant/70">
                    {recipe.steps.map((step, index) => {
                      const isDone = doneSteps.has(index);
                      return (
                        <li key={`${recipe.id}-step-${index}`}>
                          <button
                            type="button"
                            aria-pressed={isDone}
                            onClick={() => toggleStep(index)}
                            className={`w-full min-h-[52px] px-4 py-2 flex items-center gap-4 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-primary ${
                              isDone
                                ? "bg-secondary-container/40"
                                : "hover:bg-surface-container/40"
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-full font-mono font-semibold text-[0.82rem] flex items-center justify-center shrink-0 tabular-nums transition-all duration-200 ${
                                isDone
                                  ? "bg-olive text-on-secondary shadow-[0_4px_10px_-3px_rgba(93,97,59,0.6)]"
                                  : "bg-gradient-to-br from-roast to-espresso text-on-primary shadow-[0_4px_10px_-4px_rgba(26,24,22,0.5)]"
                              }`}
                            >
                              {isDone ? (
                                <CheckIcon className="w-[18px] h-[18px]" />
                              ) : (
                                index + 1
                              )}
                            </span>
                            <span
                              className={`font-body text-[0.95rem] leading-relaxed transition-colors ${
                                isDone
                                  ? "text-on-surface-variant line-through decoration-on-surface-variant/45"
                                  : "text-on-surface"
                              }`}
                            >
                              {step}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>

                <div
                  style={{ animationDelay: "210ms" }}
                  className="silvestre-enter"
                >
                  <StatusNoteSlot
                    label={recipe.statusNote.label}
                    body={recipe.statusNote.body}
                    updatedAt={recipe.statusNote.updatedAt}
                  />
                </div>
              </div>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
