"use client";

import Link from "next/link";
import { bundledImageProps } from "@/lib/bundled-images";
import { useEffect, useState } from "react";
import { AppTopBarSlot } from "@/components/stitch/ShellSlots";
import { getOpsRepository } from "@/lib/repositories";
import { refreshOps } from "@/lib/repositories/refresh";
import type { RecipeOrPrep } from "@/types/ops";

function BarThumbnail({ url }: { url: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = url && url !== failedUrl ? url : "/images/espresso_extraction.jpg";

  return (
    <img
      {...bundledImageProps(src, true)}
      sizes="56px"
      alt=""
      width={56}
      height={56}
      decoding="async"
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className="size-14 shrink-0 rounded-lg object-cover"
    />
  );
}

export default function BarManualPage() {
  const [recipes, setRecipes] = useState<RecipeOrPrep[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const stop = refreshOps(() => getOpsRepository().listRecipes("barra").then(
      (list) => { if (active) { setRecipes(list); setError(false); } },
      () => { if (active) setError(true); },
    ));
    return () => { active = false; stop(); };
  }, []);

  return (
    <div className="min-h-screen silvestre-canvas">
      <AppTopBarSlot title="Manual de barista" backHref="/" backLabel="Inicio" />
      <main className="mx-auto max-w-[1320px] px-6 py-4 space-y-4">
        <Link href="/calibracion" className="silvestre-card-light flex min-h-12 items-center gap-4 rounded-xl border border-outline-variant px-4 py-2">
          <BarThumbnail url="/images/espresso_scale.jpg" />
          Calibración de espresso →
        </Link>
        <h1 className="font-headline text-headline-lg">Recetas de barra</h1>
        {error ? <p role="alert">No se pudieron cargar las recetas.</p> :
          recipes === null ? <p>Cargando recetas…</p> :
          recipes.length === 0 ? <p>Todavía no hay recetas de barra.</p> : (
            <ul className="grid gap-4 md:grid-cols-2">
              {recipes.map((recipe) => (
                <li key={recipe.id}>
                  <Link href={`/recetas/${encodeURIComponent(recipe.slug)}`} className="silvestre-card-light flex min-h-12 h-full items-center gap-4 rounded-xl border border-outline-variant p-3">
                    <BarThumbnail url={recipe.media.url} />
                    <div className="min-w-0 break-words">
                      <h2 className="font-headline text-title-lg">{recipe.title}</h2>
                      <p className="text-on-surface-variant">{recipe.summary}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </main>
    </div>
  );
}
