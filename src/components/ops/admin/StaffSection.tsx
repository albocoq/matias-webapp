import { useState, type FormEvent } from "react";
import { ArrowForwardIcon, PersonIcon } from "@/components/stitch/Icons";
import { getOpsRepository } from "@/lib/repositories";
import {
  EditorActions,
  Field,
  formText,
  inputClass,
  panelClass,
  primaryButton,
  rowClass,
  type SaveChange,
} from "./AdminFields";

export function StaffSection({
  names,
  saveChange,
}: {
  names: string[];
  saveChange: SaveChange;
}) {
  const [editor, setEditor] = useState<{ name?: string } | null>(null);
  const repo = getOpsRepository();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = formText(new FormData(event.currentTarget), "name");
    if (
      await saveChange(
        () => repo.saveStaffMember(name, editor?.name),
        editor?.name ? "Nombre actualizado." : "Persona añadida al equipo.",
      )
    )
      setEditor(null);
  }

  async function remove() {
    const name = editor?.name;
    if (name && window.confirm(`¿Eliminar a ${name} del equipo?`)) {
      if (
        await saveChange(
          () => repo.deleteStaffMember(name),
          "Persona eliminada del equipo.",
        )
      )
        setEditor(null);
    }
  }

  return editor ? (
    <form
      className={`${panelClass} mx-auto grid w-full max-w-xl gap-4`}
      onSubmit={save}
    >
      <h2 className="font-headline text-headline-md">
        {editor.name ? "Editar persona" : "Añadir persona"}
      </h2>
      <Field label="Nombre">
        <input
          name="name"
          className={inputClass}
          defaultValue={editor.name}
          required
          pattern=".*\S.*"
          autoFocus
        />
      </Field>
      <EditorActions
        onCancel={() => setEditor(null)}
        onDelete={editor.name ? remove : undefined}
      />
    </form>
  ) : (
    <section className={`${panelClass} mx-auto w-full max-w-3xl`}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-headline text-headline-md">
          Responsables de turno
        </h2>
        <button
          type="button"
          className={primaryButton}
          onClick={() => setEditor({})}
        >
          Añadir persona
        </button>
      </header>
      {names.length ? (
        <ul className="divide-y divide-outline-variant border-t border-outline-variant">
          {names.map((name) => (
            <li key={name}>
              <button
                type="button"
                className={rowClass}
                onClick={() => setEditor({ name })}
              >
                <PersonIcon className="size-5 text-tertiary" />
                <span className="flex-1 text-title-md">{name}</span>
                <ArrowForwardIcon className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-on-surface-variant">
          Todavía no hay personas en el equipo.
        </p>
      )}
    </section>
  );
}
