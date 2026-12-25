import { useState, useRef, type FormEvent } from "react";
import { ArrowForwardIcon } from "@/components/stitch/Icons";
import { KITCHEN_CATEGORIES } from "@/lib/ops-catalog";
import { getOpsRepository } from "@/lib/repositories";
import type { RecipeCategory, RecipeOrPrep, Station } from "@/types/ops";
import {
  EditorActions,
  Field,
  formLines,
  formText,
  inputClass,
  panelClass,
  primaryButton,
  rowClass,
  type SaveChange,
} from "./AdminFields";

const categories = [
  { id: "barra", label: "Recetas de barra" },
  ...KITCHEN_CATEGORIES,
] as const;

export function RecipeSection({
  station,
  recipes,
  saveChange,
}: {
  station: Station;
  recipes: RecipeOrPrep[];
  saveChange: SaveChange;
}) {
  const [editor, setEditor] = useState<RecipeOrPrep | "new" | null>(null);
  const creationId = useRef<string | undefined>(undefined);
  const [category, setCategory] = useState<RecipeCategory | "all">("all");
  const sectionCategories = categories.filter(
    (group) => (group.id === "barra") === (station === "barra"),
  );
  const recipe = editor && editor !== "new" ? editor : undefined;
  const repo = getOpsRepository();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = formText(data, "title");
    const nextCategory = formText(data, "category") as RecipeCategory;
    const saved = await saveChange(
      () =>
        repo.saveRecipe({
          id: recipe?.id,
          expectedUpdatedAt: recipe?.updatedAt,
          creationId: recipe ? undefined : creationId.current,
          slug: formText(data, "slug"),
          title,
          category: nextCategory,
          summary: formText(data, "summary"),
          ingredients: formLines(data, "ingredients").map((line, index) => {
            const [name = "", quantity = "", unit = ""] = line
              .split("|")
              .map((part) => part.trim());
            return {
              id:
                recipe?.ingredients[index]?.id ?? `ing-${Date.now()}-${index}`,
              name,
              quantity,
              unit,
            };
          }),
          steps: formLines(data, "steps"),
          media: {
            ...recipe?.media,
            url: formText(data, "url") || null,
            alt: formText(data, "alt") || title,
          },
          statusNote: {
            label: formText(data, "status") || "Vigente",
            body: formText(data, "note"),
            updatedAt: new Date().toISOString(),
          },
        }),
      nextCategory === "barra"
        ? "Ficha guardada en el manual de barra."
        : "Ficha guardada en el manual de cocina.",
    );
    if (saved) {
      if (category !== "all" && nextCategory !== "barra")
        setCategory(nextCategory);
      setEditor(null);
    }
  }

  async function remove() {
    if (recipe && window.confirm(`¿Eliminar la ficha «${recipe.title}»?`)) {
      if (
        await saveChange(() => repo.deleteRecipe(recipe.id, recipe.updatedAt), "Ficha eliminada.")
      )
        setEditor(null);
    }
  }

  if (editor) {
    return (
      <form
        className={`${panelClass} mx-auto grid w-full max-w-4xl gap-5`}
        onSubmit={save}
      >
        <h2 className="font-headline text-headline-md">
          {recipe ? "Editar ficha" : "Nueva ficha"}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Título">
            <input
              className={inputClass}
              name="title"
              defaultValue={recipe?.title}
              required
              pattern=".*\S.*"
              autoFocus
            />
          </Field>
          <Field label="Categoría">
            <select
              className={inputClass}
              name="category"
              defaultValue={
                recipe?.category ??
                (category === "all"
                  ? station === "barra"
                    ? "barra"
                    : "recetas-y-emplatado"
                  : category)
              }
            >
              {categories.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Identificador del enlace">
          <input
            className={inputClass}
            name="slug"
            required
            pattern=".*\S.*"
            defaultValue={recipe?.slug}
            placeholder="Ej. cafe-con-leche"
          />
        </Field>
        <Field label="Resumen">
          <input
            className={inputClass}
            name="summary"
            defaultValue={recipe?.summary}
          />
        </Field>
        <fieldset className="grid gap-4 border-t border-outline-variant pt-3 md:grid-cols-2">
          <legend className="pr-3 font-headline text-title-lg">
            Preparación
          </legend>
          <Field label="Ingredientes">
            <span className="text-body-md text-on-surface-variant">
              Un ingrediente por línea, con nombre | cantidad | unidad.
            </span>
            <textarea
              name="ingredients"
              className={inputClass}
              rows={5}
              defaultValue={recipe?.ingredients
                .map((i) => [i.name, i.quantity, i.unit].join(" | "))
                .join("\n")}
            />
          </Field>
          <Field label="Pasos">
            <span className="text-body-md text-on-surface-variant">
              Un paso por línea, en orden de preparación.
            </span>
            <textarea
              name="steps"
              className={inputClass}
              rows={5}
              defaultValue={recipe?.steps.join("\n")}
            />
          </Field>
        </fieldset>
        <details className="border-y border-outline-variant">
          <summary className="min-h-12 cursor-pointer py-3 text-label-lg">
            Imagen y estado de la ficha
          </summary>
          <div className="grid gap-4 pb-4 md:grid-cols-2">
            <Field label="Enlace o ruta de la imagen">
              <input
                name="url"
                className={inputClass}
                defaultValue={recipe?.media.url ?? ""}
              />
            </Field>
            <Field label="Texto alternativo">
              <input
                name="alt"
                className={inputClass}
                defaultValue={recipe?.media.alt}
              />
            </Field>
            <Field label="Etiqueta de estado">
              <input
                name="status"
                className={inputClass}
                defaultValue={recipe?.statusNote.label ?? "Vigente"}
              />
            </Field>
            <Field label="Nota de estado">
              <input
                name="note"
                className={inputClass}
                defaultValue={recipe?.statusNote.body}
              />
            </Field>
          </div>
        </details>
        <EditorActions
          onCancel={() => setEditor(null)}
          onDelete={recipe ? remove : undefined}
        />
      </form>
    );
  }

  return (
    <section className="grid gap-4 md:grid-cols-2 md:items-start">
      <div className="flex flex-wrap items-end justify-end gap-3 md:col-span-2">
        {station === "cocina" && (
          <div className="mr-auto">
            <Field label="Categoría">
              <select
                className={inputClass}
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as typeof category)
                }
              >
                <option value="all">Todas las categorías</option>
                {sectionCategories.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <button
          type="button"
          className={primaryButton}
          onClick={() => { creationId.current = crypto.randomUUID?.(); setEditor("new"); }}
        >
          Nueva ficha
        </button>
      </div>
      {sectionCategories
        .filter((group) => category === "all" || category === group.id)
        .map((group) => {
          const entries = recipes.filter(
            (entry) => entry.category === group.id,
          );
          return (
            <section
              key={group.id}
              className={`silvestre-card-light overflow-hidden rounded-lg border border-outline-variant ${station === "barra" || category !== "all" ? "md:col-span-2" : ""}`}
            >
              <h2 className="border-b border-outline-variant bg-surface-container px-5 py-3 font-headline text-headline-md">
                {group.label}
              </h2>
              {entries.length ? (
                <ul className="divide-y divide-outline-variant">
                  {entries.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        className={rowClass}
                        onClick={() => setEditor(entry)}
                      >
                        <span className="flex-1 text-title-md">
                          {entry.title}
                        </span>
                        <span className="rounded-full bg-secondary-container px-3 py-1 text-label-sm text-on-secondary-container">
                          {entry.statusNote.label}
                        </span>
                        <ArrowForwardIcon className="size-4 shrink-0 text-tertiary" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-on-surface-variant">
                  Todavía no hay fichas en esta categoría.
                </p>
              )}
            </section>
          );
        })}
    </section>
  );
}
