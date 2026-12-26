import { useEffect, useMemo, useState } from "react";
import { CAFE_TIME_ZONE, getCafeDateKey, getCafeMonthRange } from "@/lib/shift-reset";
import { getOpsRepository } from "@/lib/repositories";
import { Field, inputClass, secondaryButton } from "./AdminFields";
import { HISTORY_PAGE_SIZE } from "@/lib/repositories/ops-validation";
import { ArrowForwardIcon, CheckCircleIcon, InfoIcon } from "@/components/stitch/Icons";
import { areas, describe } from "./history";

const dateLabel = new Intl.DateTimeFormat("es-ES", {
  timeZone: CAFE_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeLabel = new Intl.DateTimeFormat("es-ES", {
  timeZone: CAFE_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});
type Row = ReturnType<typeof describe>;
const shiftMilestones = "turnos";
const milestoneStyles = {
  start: { row: "border-l-tertiary bg-tertiary-container/30", badge: "bg-tertiary-container text-on-tertiary-container", Icon: ArrowForwardIcon },
  end: { row: "border-l-success bg-success/5", badge: "bg-success text-on-success", Icon: CheckCircleIcon },
  reopen: { row: "border-l-warning bg-warning/5", badge: "bg-warning/15 text-warning", Icon: InfoIcon },
};

export function HistorySection() {
  const [month, setMonth] = useState(() => getCafeDateKey().slice(0, 7));
  const [area, setArea] = useState(shiftMilestones);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [limit, setLimit] = useState(40);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const range = useMemo(() => {
    const dates = getCafeMonthRange(month);
    const now = new Date().toISOString();
    return { start: dates.start, end: now > dates.start && now < dates.end ? now : dates.end };
  }, [month, refresh]);
  useEffect(() => {
    let active = true;
    if (offset === 0) setRows(null);
    setError("");
    setPageLoading(true);
    getOpsRepository()
      .listHistory(range.start, range.end, offset)
      .then((entries) => {
        if (active) {
          const page = entries.map(describe).filter((row) => row.fields.length);
          setRows(previous => offset === 0 ? page : [...(previous ?? []), ...page]);
          setHasMore(entries.length === HISTORY_PAGE_SIZE);
        }
      })
      .catch(() => {
        if (active) setError("No se pudo cargar el historial. Vuelve a intentarlo.");
      })
      .finally(() => { if (active) setPageLoading(false); });
    return () => { active = false; };
  }, [range, offset]);
  const search = query.trim().toLocaleLowerCase("es");
  const matches =
    rows?.filter(
      (row) =>
        (!area || (area === shiftMilestones ? row.milestone !== null : row.area === area)) &&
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
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value) && !event.target.value.startsWith("0000")) {
                setOffset(0);
                setHasMore(false);
                setMonth(event.target.value);
                setLimit(40);
              }
            }}
          />
        </Field>
        <Field label="Mostrar">
          <select
            className={inputClass}
            value={area}
            onChange={(event) => setArea(event.target.value)}
          >
            <option value={shiftMilestones}>Inicio y fin de turno</option>
            <option value="">Toda la actividad</option>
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
          onClick={() => { setOffset(0); setHasMore(false); setRefresh((value) => value + 1); }}
        >
          Actualizar
        </button>
      </div>
      {area === shiftMilestones && (
        <p className="text-body-md text-on-surface-variant">
          El inicio corresponde a la primera actividad registrada en el checklist y el fin a su finalización.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-error">
          {error}
        </p>
      ) : !rows ? (
        <p role="status">Cargando historial…</p>
      ) : !matches.length ? (
        <p role="status">
          {area === shiftMilestones && !query
            ? "No hay inicios o fines de turno en la actividad cargada."
            : area || query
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
            {entries.map((row, index) => {
              const style = row.milestone ? milestoneStyles[row.milestone] : null;
              const Icon = style?.Icon;
              return (
                <details key={row.at + index + row.context} className={`group border-l-4 ${style?.row ?? "border-l-transparent"}`}>
                  <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface-container md:grid-cols-[4.5rem_11rem_1fr_auto]">
                    <time dateTime={row.at} className={`font-mono tabular-nums ${style ? "text-title-lg font-semibold" : "text-body-md"}`}>
                      {timeLabel.format(new Date(row.at))}
                    </time>
                    <span className={style ? `inline-flex w-fit items-center gap-2 rounded-md px-2.5 py-1.5 text-label-lg font-semibold ${style.badge}` : "text-label-lg text-tertiary"}>
                      {Icon && <Icon className="size-5 shrink-0" />}
                      {style ? row.title : row.area}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere] col-span-2 row-start-2 md:col-span-1 md:row-auto">
                      {!style && <strong className="block text-title-md">{row.title}</strong>}
                      <span className={style ? "block text-title-md font-semibold text-on-surface" : "text-body-md text-on-surface-variant"}>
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
              );
            })}
          </div>
        </section>
      ))}
      {hasMore && (area || query) && <p className="text-body-md">Los filtros se aplican a la actividad cargada.</p>}
      {matches.length > limit && (
        <button
          className={secondaryButton}
          onClick={() => setLimit(limit + 40)}
        >
          Ver más actividad
        </button>
      )}
      {hasMore && (
        <button className={secondaryButton} type="button" disabled={pageLoading || Boolean(error)}
          onClick={() => { setLimit(value => value + HISTORY_PAGE_SIZE); setOffset(value => value + HISTORY_PAGE_SIZE); }}>
          {pageLoading ? "Cargando…" : "Cargar más actividad"}
        </button>
      )}
    </section>
  );
}
