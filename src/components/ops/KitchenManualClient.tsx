"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowForwardIcon } from "@/components/stitch/Icons";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { KITCHEN_CATEGORIES } from "@/data/seed";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import type { KitchenCategory, RecipeOrPrep } from "@/types/ops";
import Image from "next/image";

const CATEGORY_VISUALS: Record<
  KitchenCategory,
  { image: string; badge: string; dotClass: string; hoverClass: string }
> = {
  "recetas-y-emplatado": {
    image: "/images/avocado_toast.jpg",
    badge: "01 · Emplatado",
    dotClass: "bg-caramel",
    hoverClass:
      "group-hover:bg-espresso group-hover:text-on-primary group-hover:border-espresso",
  },
  "mise-en-place": {
    image: "/images/mise_en_place.jpg",
    badge: "02 · Estación fría",
    dotClass: "bg-secondary-container",
    hoverClass:
      "group-hover:bg-secondary group-hover:text-on-secondary group-hover:border-secondary",
  },
  elaboraciones: {
    image: "/images/elaboraciones.jpg",
    badge: "03 · Bases",
    dotClass: "bg-tertiary",
    hoverClass:
      "group-hover:bg-tertiary group-hover:text-on-tertiary group-hover:border-tertiary",
  },
  "limpieza-y-procedimientos": {
    image: "/images/limpieza_cocina.jpg",
    badge: "04 · Protocolo",
    dotClass: "bg-sand",
    hoverClass:
      "group-hover:bg-roast group-hover:text-on-primary group-hover:border-roast",
  },
};

export function KitchenManualClient() {
  const repo = useMemo(() => getOpsRepository(), []);
  const [recipes, setRecipes] = useState<RecipeOrPrep[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<
    KitchenCategory | "all"
  >("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stop = refreshOps(() => repo
      .listRecipes()
      .then((list) => {
        if (!active) return;
        setError(null);
        setRecipes(list.filter((recipe) => recipe.category !== "barra"));
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Error al cargar el manual.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      }));
    return () => {
      active = false;
      stop();
    };
  }, [repo]);

  const counts = useMemo(() => {
    const map = new Map<RecipeOrPrep["category"], number>();
    for (const recipe of recipes) {
      map.set(recipe.category, (map.get(recipe.category) ?? 0) + 1);
    }
    return map;
  }, [recipes]);

  const visibleRecipes = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return recipes.filter((recipe) => {
      if (selectedCategory !== "all" && recipe.category !== selectedCategory) {
        return false;
      }
      if (!normalized) return true;
      return (
        recipe.title.toLowerCase().includes(normalized) ||
        recipe.summary.toLowerCase().includes(normalized)
      );
    });
  }, [recipes, selectedCategory, query]);

  const activeCategoryLabel =
    selectedCategory === "all"
      ? "Todas las fichas"
      : KITCHEN_CATEGORIES.find((cat) => cat.id === selectedCategory)?.label ??
        "Fichas";

  return (
    <div
      data-route="manual-cocina"
      className="min-h-screen flex flex-col silvestre-canvas"
    >
      <AppTopBarSlot title="Manual de cocina" backHref="/" />

      <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-6 flex flex-col gap-6">
        <header className="silvestre-enter flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-outline-variant/80">
          <div>
            <span className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-tertiary block">
              Operativa diaria · Cocina
            </span>
            <h1 className="font-headline font-semibold text-[2.15rem] leading-[1.08] tracking-[-0.02em] text-on-surface mt-1">
              Estación de cocina
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {selectedCategory !== "all" ? (
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className="min-h-[48px] px-5 rounded-full border border-outline bg-surface-low text-on-surface font-body text-label-lg shadow-[0_4px_14px_-12px_rgba(26,24,22,0.2)] transition-all duration-state-change ease-state-change hover:bg-surface-container active:scale-[0.98]"
              >
                Ver todas ({recipes.length})
              </button>
            ) : null}
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-outline-variant bg-surface-low/90 font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
              <span
                className="w-2 h-2 rounded-full bg-secondary"
                aria-hidden="true"
              />
              {KITCHEN_CATEGORIES.length} áreas · {recipes.length} fichas
            </span>
          </div>
        </header>

        {error ? (
          <aside
            role="alert"
            data-slot="error-banner"
            className="rounded-[14px] border border-error/30 border-l-[3px] border-l-error bg-error/10 text-error px-4 py-3 font-body text-body-md"
          >
            {error}
          </aside>
        ) : null}

        <section
          aria-label="Categorías de cocina"
          data-slot="kitchen-categories"
          className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 items-stretch"
        >
          {KITCHEN_CATEGORIES.map((category, idx) => {
            const visual = CATEGORY_VISUALS[category.id];
            const isActive = selectedCategory === category.id;
            const count = counts.get(category.id) ?? 0;

            return (
              <article
                key={category.id}
                data-category-id={category.id}
                style={{ animationDelay: `${idx * 55}ms` }}
                className="silvestre-enter"
              >
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    setSelectedCategory(isActive ? "all" : category.id)
                  }
                  className={`silvestre-card-photo group w-full text-left rounded-[18px] border bg-surface-low overflow-hidden flex flex-col transition-all duration-300 ease-out hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-primary active:translate-y-0 active:scale-[0.99] ${
                    isActive
                      ? "border-tertiary ring-2 ring-tertiary/40"
                      : "border-outline-variant/90 hover:border-tertiary/60"
                  }`}
                >
                  <div className="relative w-full h-[188px] overflow-hidden bg-espresso">
                    <Image
                      src={visual.image}
                      fill
                      alt={category.label}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#120f0d]/65 via-transparent to-[#1a1816]/25"
                      aria-hidden="true"
                    />
                    <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-espresso/68 backdrop-blur-md text-on-primary font-mono text-[0.7rem] uppercase tracking-[0.14em] border border-on-primary/18">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${visual.dotClass}`}
                        aria-hidden="true"
                      />
                      {visual.badge}
                    </span>
                    <span className="absolute top-3.5 right-3.5 inline-flex items-center px-3 py-1.5 rounded-full bg-espresso/68 backdrop-blur-md text-on-primary/95 font-mono text-[0.7rem] border border-on-primary/18 tabular-nums">
                      {count} {count === 1 ? "ficha" : "fichas"}
                    </span>
                    {isActive ? (
                      <span className="absolute bottom-3 left-3.5 px-3 py-1 rounded-full bg-tertiary text-on-tertiary font-mono text-[0.66rem] uppercase tracking-[0.12em]">
                        Filtro activo
                      </span>
                    ) : null}
                  </div>
                  <div className="w-full px-6 py-4 bg-gradient-to-b from-surface-low to-surface/60 border-t border-outline-variant/80 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-headline font-semibold text-[1.45rem] leading-tight text-on-surface tracking-[-0.015em]">
                        {category.label}
                      </h2>
                      <p className="font-body text-body-md text-on-surface-variant mt-0.5 line-clamp-1">
                        {category.description}
                      </p>
                    </div>
                    <span
                      className={`w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ease-out ${
                        isActive
                          ? "bg-espresso text-on-primary border-espresso"
                          : `bg-surface border-outline-variant text-on-surface ${visual.hoverClass}`
                      }`}
                    >
                      <ArrowForwardIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </section>
          
        <section
          aria-label="Recetas y procedimientos"
          data-slot="recipe-list"
          style={{ animationDelay: "220ms" }}
          className="silvestre-enter silvestre-card-light rounded-[18px] border border-outline-variant/90 overflow-hidden"
        >
          <header className="px-6 py-4 bg-surface-container/75 border-b border-outline-variant/85 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <h2 className="font-headline font-semibold text-[1.45rem] text-on-surface tracking-[-0.015em]">
                {activeCategoryLabel}
              </h2>
              <span className="font-mono text-[0.72rem] text-on-surface-variant tabular-nums">
                {visibleRecipes.length}{" "}
                {visibleRecipes.length === 1 ? "ficha" : "fichas"}
              </span>
            </div>
            <div className="w-full sm:w-auto sm:min-w-[260px]">
              <label htmlFor="recipe-search" className="sr-only">
                Buscar ficha
              </label>
              <input
                id="recipe-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar ficha o preparación..."
                className="w-full min-h-[48px] px-4 py-2 rounded-full border border-outline bg-surface-low text-on-surface font-body text-body-md placeholder:text-on-surface-variant/65 focus:border-primary focus:outline-none focus:ring-2 focus:ring-tertiary/25"
              />
            </div>
          </header>

          {loading ? (
            <p className="p-8 font-body text-body-lg text-on-surface-variant">
              Cargando fichas...
            </p>
          ) : visibleRecipes.length === 0 ? (
            <div className="p-8 flex flex-col items-center gap-3 text-center">
              <p className="font-body text-body-lg text-on-surface-variant">
                No hay fichas que coincidan con el filtro actual.
              </p>
              {(selectedCategory !== "all" || query.trim()) ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setQuery("");
                  }}
                  className="min-h-[48px] px-5 rounded-full border border-outline bg-surface text-on-surface font-body text-label-lg hover:bg-surface-container transition-colors"
                >
                  Restablecer filtros
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant/75">
              {visibleRecipes.map((recipe) => {
                const catLabel =
                  KITCHEN_CATEGORIES.find((c) => c.id === recipe.category)
                    ?.label ?? recipe.category;
                return (
                  <li key={recipe.id} data-recipe-slug={recipe.slug}>
                    <Link
                      href={`/recetas/${recipe.slug}`}
                      className="group min-h-[76px] px-6 py-4 flex items-center justify-between gap-4 transition-colors duration-200 hover:bg-surface-container/55 focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-2.5">
                          <h3 className="font-body font-semibold text-[1.08rem] text-on-surface group-hover:text-roast transition-colors">
                            {recipe.title}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-surface-container/90 border border-outline-variant/80 font-mono text-[0.68rem] text-on-surface-variant">
                            {catLabel}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant mt-0.5 line-clamp-1">
                          {recipe.summary}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-secondary-container/85 border border-secondary/20 text-on-secondary-container font-body text-[0.75rem] font-medium">
                          {recipe.statusNote.label}
                        </span>
                        <span className="w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface flex items-center justify-center transition-all duration-200 group-hover:bg-espresso group-hover:text-on-primary group-hover:border-espresso">
                          <ArrowForwardIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
