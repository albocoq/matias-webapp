import type {
  ChecklistItem,
  ChecklistRun,
  ChecklistRunResolution,
  ChecklistSessionKey,
  LocalDateKey,
  ShiftType,
  Station,
} from "../types/ops.ts";

export const VALID_SHIFTS: readonly ShiftType[] = ["apertura", "cierre"];
export const VALID_STATIONS: readonly Station[] = ["barra", "cocina"];

export function isShiftType(value: string): value is ShiftType {
  return value === "apertura" || value === "cierre";
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Formats the device's local calendar date as YYYY-MM-DD.
 * Intentionally avoids `toISOString()` so UTC offset shifts never reset checklists early/late.
 */
export function getLocalDateKey(date: Date = new Date()): LocalDateKey {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}` as LocalDateKey;
}

export function buildChecklistSessionKey(
  dateKey: LocalDateKey,
  shift: ShiftType,
): ChecklistSessionKey {
  return `${dateKey}::${shift}`;
}

export function createEmptyChecklistRun(
  shift: ShiftType,
  now: Date = new Date(),
): ChecklistRun {
  const dateKey = getLocalDateKey(now);
  return {
    sessionKey: buildChecklistSessionKey(dateKey, shift),
    dateKey,
    shift,
    stations: {
      barra: {
        responsibleName: "",
        checkedItemIds: [],
        finalizedAt: null,
      },
      cocina: {
        responsibleName: "",
        checkedItemIds: [],
        finalizedAt: null,
      },
    },
    updatedAt: now.toISOString(),
  };
}

/**
 * Returns true when an existing checklist run belongs to a different local date or shift.
 */
export function isChecklistRunStale(
  run: Pick<ChecklistRun, "dateKey" | "shift" | "sessionKey">,
  shift: ShiftType,
  now: Date = new Date(),
): boolean {
  const currentDateKey = getLocalDateKey(now);
  const expectedSessionKey = buildChecklistSessionKey(currentDateKey, shift);
  return (
    run.dateKey !== currentDateKey ||
    run.shift !== shift ||
    run.sessionKey !== expectedSessionKey
  );
}

/**
 * Returns the active checklist run for today + shift, resetting cleanly when stale or missing.
 */
export function resolveChecklistRun(
  existing: ChecklistRun | null | undefined,
  shift: ShiftType,
  now: Date = new Date(),
): ChecklistRunResolution {
  if (!existing || isChecklistRunStale(existing, shift, now)) {
    return {
      run: createEmptyChecklistRun(shift, now),
      wasReset: Boolean(existing),
    };
  }

  return {
    run: existing,
    wasReset: false,
  };
}

export function setStationResponsibleName(
  run: ChecklistRun,
  station: Station,
  responsibleName: string,
  now: Date = new Date(),
): ChecklistRun {
  return {
    ...run,
    updatedAt: now.toISOString(),
    stations: {
      ...run.stations,
      [station]: {
        ...run.stations[station],
        responsibleName,
      },
    },
  };
}

export function toggleChecklistItem(
  run: ChecklistRun,
  station: Station,
  itemId: string,
  now: Date = new Date(),
): ChecklistRun {
  const stationState = run.stations[station];
  const exists = stationState.checkedItemIds.includes(itemId);
  const checkedItemIds = exists
    ? stationState.checkedItemIds.filter((id) => id !== itemId)
    : [...stationState.checkedItemIds, itemId];

  return {
    ...run,
    updatedAt: now.toISOString(),
    stations: {
      ...run.stations,
      [station]: {
        ...stationState,
        checkedItemIds,
        finalizedAt: exists ? null : stationState.finalizedAt,
      },
    },
  };
}

export function finalizeStationChecklist(
  run: ChecklistRun,
  station: Station,
  now: Date = new Date(),
): ChecklistRun {
  return {
    ...run,
    updatedAt: now.toISOString(),
    stations: {
      ...run.stations,
      [station]: {
        ...run.stations[station],
        finalizedAt: now.toISOString(),
      },
    },
  };
}

export function getStationCompletionSummary(
  items: readonly ChecklistItem[],
  run: ChecklistRun,
  shift: ShiftType,
  station: Station,
): {
  total: number;
  completed: number;
  requiredTotal: number;
  requiredCompleted: number;
  canFinalize: boolean;
} {
  const stationItems = items.filter(
    (item) => item.shift === shift && item.station === station,
  );
  const checkedSet = new Set(run.stations[station].checkedItemIds);

  const total = stationItems.length;
  const completed = stationItems.filter((item) => checkedSet.has(item.id)).length;
  const requiredItems = stationItems.filter((item) => item.required);
  const requiredTotal = requiredItems.length;
  const requiredCompleted = requiredItems.filter((item) =>
    checkedSet.has(item.id),
  ).length;
  const hasResponsible = run.stations[station].responsibleName.trim().length > 0;

  return {
    total,
    completed,
    requiredTotal,
    requiredCompleted,
    canFinalize: hasResponsible && requiredCompleted === requiredTotal && total > 0,
  };
}

/** Milliseconds remaining until the next local midnight, for optional live auto-reset timers. */
export function getMsUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    500,
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}
