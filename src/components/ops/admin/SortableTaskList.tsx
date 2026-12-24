import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { ArrowForwardIcon } from "@/components/stitch/Icons";
import type { ChecklistItem } from "@/types/ops";
import { rowClass } from "./AdminFields";

interface Gesture {
  pointer: number;
  from: number;
  startY: number;
  scrollY: number;
  rows: DOMRect[];
  y: number;
}

function position(gesture: Gesture) {
  const { rows, from, startY, y, scrollY } = gesture;
  const row = rows[from]!;
  const delta = y - startY + window.scrollY - scrollY;
  const offset = Math.max(
    rows[0]!.top - row.top,
    Math.min(delta, rows[rows.length - 1]!.bottom - row.bottom),
  );
  const edge = offset > 0 ? row.bottom + offset : row.top + offset;
  let to = from;
  rows.forEach((rect, index) => {
    const middle = rect.top + rect.height / 2;
    if (index < from && edge < middle) to = Math.min(to, index);
    if (index > from && edge > middle) to = Math.max(to, index);
  });
  return { from, to, offset, height: row.height };
}

export function SortableTaskList({
  tasks,
  onEdit,
  onMove,
}: {
  tasks: ChecklistItem[];
  onEdit: (task: ChecklistItem) => void;
  onMove: (task: ChecklistItem, order: number) => Promise<boolean>;
}) {
  const list = useRef<HTMLUListElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef(0);
  const [preview, setPreview] = useState<ReturnType<typeof position> | null>(
    null,
  );

  const [droppedOrder, setDroppedOrder] = useState<ChecklistItem[] | null>(
    null,
  );
  const releaseTops = useRef<Map<Element, number> | null>(null);

  useLayoutEffect(() => {
    const tops = releaseTops.current;
    releaseTops.current = null;
    if (
      !tops ||
      !list.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // Settle each row from its on-screen position into its new layout slot.
    for (const row of list.current.children) {
      const previous = tops.get(row);
      if (previous === undefined) continue;
      const delta = previous - row.getBoundingClientRect().top;
      if (Math.abs(delta) > 0.5)
        row.animate(
          [
            { transform: `translateY(${delta}px)` },
            { transform: "translateY(0)" },
          ],
          { duration: 150, easing: "ease-out" },
        );
    }
  }, [droppedOrder]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function cancel() {
    gesture.current = null;
    cancelAnimationFrame(frame.current);
    setPreview(null);
  }

  function start(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (
      !list.current ||
      tasks.length < 2 ||
      !event.isPrimary ||
      event.button !== 0 ||
      gesture.current
    )
      return;
    for (const row of list.current.children) {
      for (const animation of row.getAnimations()) animation.cancel();
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const drag: Gesture = {
      pointer: event.pointerId,
      from,
      startY: event.clientY,
      y: event.clientY,
      scrollY: window.scrollY,
      rows: Array.from(list.current.children, (row) =>
        row.getBoundingClientRect(),
      ),
    };
    gesture.current = drag;
    setPreview(position(drag));
    function scroll() {
      if (gesture.current !== drag) return;
      const bounds = list.current!.getBoundingClientRect();
      let step = 0;
      if (drag.y < 64 && bounds.top < 0) step = -8;
      if (
        drag.y > window.innerHeight - 64 &&
        bounds.bottom > window.innerHeight
      )
        step = 8;
      if (step) {
        window.scrollBy(0, step);
        setPreview(position(drag));
      }
      frame.current = requestAnimationFrame(scroll);
    }
    frame.current = requestAnimationFrame(scroll);
  }

  function move(event: PointerEvent<HTMLButtonElement>, drop: boolean) {
    const drag = gesture.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    drag.y = event.clientY;
    const next = position(drag);
    if (!drop) return setPreview(next);
    if (next.to !== next.from && list.current) {
      releaseTops.current = new Map(
        Array.from(list.current.children, (row) => [
          row,
          row.getBoundingClientRect().top,
        ]),
      );
      const moved = tasks[next.from]!;
      const ordered = tasks.filter((task) => task.id !== moved.id);
      ordered.splice(next.to, 0, moved);
      setDroppedOrder(ordered);
      void onMove(moved, next.to + 1).finally(() => setDroppedOrder(null));
    }
    cancel();
  }

  return (
    <ul ref={list} className="divide-y divide-outline-variant">
      {(droppedOrder ?? tasks).map((task, index) => {
        const lifted = preview?.from === index;
        let offset = 0;
        if (preview) {
          if (lifted) offset = preview.offset;
          else if (index > preview.from && index <= preview.to)
            offset = -preview.height;
          else if (index < preview.from && index >= preview.to)
            offset = preview.height;
        }
        return (
          <li
            key={task.id}
            className={`relative flex items-center bg-surface-low ${lifted ? "z-10 shadow-lg ring-1 ring-tertiary/50" : preview ? "motion-safe:transition-transform motion-safe:duration-150" : ""}`}
            style={{
              transform: offset ? `translateY(${offset}px)` : undefined,
            }}
          >
            <button
              type="button"
              disabled={tasks.length < 2}
              className="grid min-h-12 w-12 shrink-0 touch-none select-none place-items-center self-stretch text-on-surface-variant/70 enabled:cursor-grab active:cursor-grabbing focus-visible:outline-tertiary"
              aria-label={`Mover ${task.title}. Posición ${index + 1} de ${tasks.length}.`}
              title="Arrastra para mover o usa las flechas arriba y abajo"
              onPointerDown={(event) => start(event, index)}
              onPointerMove={(event) => move(event, false)}
              onPointerUp={(event) => move(event, true)}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
              onKeyDown={(event) => {
                if (event.key === "Escape") return cancel();
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                  return;
                event.preventDefault();
                const order = index + (event.key === "ArrowUp" ? 0 : 2);
                if (!gesture.current && order >= 1 && order <= tasks.length)
                  onMove(task, order);
              }}
            >
              <svg
                width="16"
                height="22"
                viewBox="0 0 16 22"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M4 3a1.8 1.8 0 1 0 .01 0M12 3a1.8 1.8 0 1 0 .01 0M4 10a1.8 1.8 0 1 0 .01 0M12 10a1.8 1.8 0 1 0 .01 0M4 17a1.8 1.8 0 1 0 .01 0M12 17a1.8 1.8 0 1 0 .01 0" />
              </svg>
            </button>
            <button
              type="button"
              className={`${rowClass} min-w-0 flex-1 pl-0`}
              onClick={() => onEdit(task)}
            >
              <span className="flex-1">
                <span className="block text-title-md">{task.title}</span>
                <span className="text-body-md text-on-surface-variant">
                  {task.required ? "Obligatoria" : "Opcional"}
                </span>
              </span>
              <ArrowForwardIcon className="size-4 shrink-0 text-tertiary" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
