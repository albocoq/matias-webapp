"use client";

import { AppTopBarSlot } from "@/components/stitch/ShellSlots";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="min-h-screen flex flex-col">
      <AppTopBarSlot title="Error de carga" backHref="/" />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-headline text-headline-lg">No se pudo cargar la pantalla</h1>
        <p>Comprueba la conexión e inténtalo de nuevo.</p>
        <button type="button" onClick={retry} className="min-h-12 rounded-md bg-primary px-6 text-on-primary">
          Volver a intentar
        </button>
      </main>
    </div>
  );
}
