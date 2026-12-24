import type { ReactNode } from "react";

export const inputClass =
  "w-full min-h-12 rounded-md border border-outline bg-surface-low px-3 py-2 text-body-lg focus:outline-tertiary";
export const primaryButton =
  "min-h-12 rounded-full bg-primary px-5 font-body text-label-lg text-on-primary hover:bg-roast disabled:opacity-50";
export const secondaryButton =
  "min-h-12 rounded-full border border-outline bg-surface-low px-5 font-body text-label-lg hover:bg-surface-container";
export const panelClass =
  "silvestre-card-light rounded-lg border border-outline-variant p-5 md:p-6";
export const rowClass =
  "flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left hover:bg-surface-container focus-visible:outline-tertiary";

export type SaveChange = (
  operation: () => Promise<unknown>,
  message: string,
  keepScroll?: boolean,
) => Promise<boolean>;

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="text-label-lg text-on-surface-variant">{label}</span>
      {children}
    </label>
  );
}

export function EditorActions({
  onCancel,
  onDelete,
}: {
  onCancel: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-outline-variant pt-4">
      {onDelete && (
        <button
          type="button"
          className="mr-auto min-h-12 px-3 text-label-lg text-error"
          onClick={onDelete}
        >
          Eliminar
        </button>
      )}
      <button type="button" className={secondaryButton} onClick={onCancel}>
        Cancelar
      </button>
      <button type="submit" className={primaryButton}>
        Guardar cambios
      </button>
    </div>
  );
}

export function formText(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

export function formLines(data: FormData, name: string) {
  return formText(data, name)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
