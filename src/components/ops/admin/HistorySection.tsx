import { useEffect, useState } from "react";
import { getLocalDateKey } from "@/lib/shift-reset";
import { getOpsRepository } from "@/lib/repositories";
import { Field, inputClass, secondaryButton } from "./AdminFields";
import { areas, describe } from "./history";

const dateLabel = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeLabel = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
});
type Row = ReturnType<typeof describe>;

export function HistorySection() {
  const [month, setMonth] = useState(() => getLocalDateKey().slice(0, 7));
  const [area, setArea] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    let active = true;
    const start = new Date(month + "-01T00:00:00");
    const end = new Date(start);
    end.setMonth(start.getMonth() + 1);
    setRows(null);
    setError("");
    getOpsRepository()
      .listHistory(start.toISOString(), end.toISOString())
      .then((entries) => {
        if (active)
          setRows(entries.map(describe).filter((row) => row.fields.length));
      })
      .catch(() => {
        if (active)
          setError("No se pudo cargar el historial. Vuelve a intentarlo.");
      });
    return () => {
      active = false;
    };
  }, [month, refresh]);
  const search = query.trim().toLocaleLowerCase("es");
  const matches =
    rows?.filter(
      (row) =>
        (!area || row.area === area) &&
        (!search ||
          [
            row.context,
            row.title,
            ...row.fields.flatMap((key) => [key, row.before[key], row.after[key]]),
          ]
            .join(" ")
            .toLocaleLowerCase("es")
            .includes(search)),
    ) ?? [];
  const groups = new Map<string, Row[]>();
  for (const row of matches.slice(0, limit)) {
    const day = dateLabel.format(new Date(row.at));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(row);
  }
  return (
    <section className="grid gap-5">
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[auto_auto_1fr_auto]">
        <Field label="Mes">
          <input
            type="month"
            className={inputClass}
            value={month}
            onChange={(event) => {
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value)) {
                setMonth(event.target.value);
                setLimit(40);
              }
            }}
          />
        </Field>
        <Field label="Área">
          <select
            className={inputClass}
            value={area}
            onChange={(event) => setArea(event.target.value)}
          >
            <option value="">Todas las áreas</option>
            {areas.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Buscar">
          <input
            type="search"
            className={inputClass}
            placeholder="Persona, tarea o ficha"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </Field>
        <button
          className={secondaryButton}
          onClick={() => setRefresh((value) => value + 1)}
        >
          Actualizar
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-error">
          {error}
        </p>
      ) : !rows ? (
        <p role="status">Cargando historial…</p>
      ) : !matches.length ? (
        <p role="status">
          {area || query
            ? "No hay resultados con estos filtros."
            : "No hay actividad registrada este mes."}
        </p>
      ) : null}
      {Array.from(groups, ([day, entries]) => (
        <section key={day}>
          <h2 className="mb-3 font-headline text-headline-md first-letter:uppercase">
            {day}
          </h2>
          <div className="silvestre-card-light divide-y divide-outline-variant overflow-hidden rounded-lg border border-outline-variant">
            {entries.map((row, index) => (
              <details key={row.at + index + row.context} className="group">
                <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-container md:grid-cols-[4rem_10rem_1fr_auto]">
                  <time dateTime={row.at} className="font-mono text-body-md">
                    {timeLabel.format(new Date(row.at))}
                  </time>
                  <span className="text-label-lg text-tertiary">
                    {row.area}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere] col-span-2 row-start-2 md:col-span-1 md:row-auto">
                    <strong className="block text-title-md">{row.title}</strong>
                    <span className="text-body-md text-on-surface-variant">
                      {row.context}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="col-start-3 row-start-1 text-xl group-open:rotate-180 md:col-start-4"
                  >
                    ⌄
                  </span>
                </summary>
                <table className="w-full table-fixed bg-surface-container/50 text-left text-body-md [overflow-wrap:anywhere] [&_td]:whitespace-pre-line [&_td]:p-3 [&_th]:p-3">
                  <thead>
                    <tr>
                      <th>Detalle</th>
                      <th>Antes</th>
                      <th>Después</th>
                    </tr>
                  </thead>
                  <tbody>
                    {row.fields.map((field) => (
                      <tr
                        key={field}
                        className="border-t border-outline-variant align-top"
                      >
                        <th scope="row">{field}</th>
                        <td>{row.before[field] || "—"}</td>
                        <td>{row.after[field] || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ))}
          </div>
        </section>
      ))}
      {matches.length > limit && (
        <button
          className={secondaryButton}
          onClick={() => setLimit(limit + 40)}
        >
          Ver más actividad
        </button>
      )}
    </section>
  );
}
