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

export function getLocalDateKey(date: Date = new Date()): LocalDateKey {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}` as LocalDateKey;
}

export const CAFE_TIME_ZONE = "Europe/Madrid";

export function getCafeDateKey(date: Date = new Date(), timeZone: string = CAFE_TIME_ZONE): LocalDateKey {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date) as LocalDateKey;
}

export function getCafeHour(date: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: CAFE_TIME_ZONE, hour: "2-digit", hourCycle: "h23",
  }).format(date));
}

export function getCafeMonthRange(month: string) {
  const [year, value] = month.split("-").map(Number);
  if (!year || !value || value < 1 || value > 12) throw new Error("Mes inválido.");
  function midnight(monthOffset: number) {
    const utc = new Date(0);
    utc.setUTCFullYear(year!, value! - 1 + monthOffset, 1);
    const offset = new Intl.DateTimeFormat("en-US", {
      timeZone: CAFE_TIME_ZONE, timeZoneName: "shortOffset",
    }).formatToParts(utc).find(part => part.type === "timeZoneName")?.value;
    // Madrid changes its clock after midnight; the offset at UTC midnight is valid here.
    const hours = Number(offset?.replace("GMT", "") || "0");
    return new Date(utc.getTime() - hours * 3600000).toISOString();
  }
  return { start: midnight(0), end: midnight(1) };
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
  const dateKey = getCafeDateKey(now);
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

export function isChecklistRunStale(
  run: Pick<ChecklistRun, "dateKey" | "shift" | "sessionKey">,
  shift: ShiftType,
  now: Date = new Date(),
): boolean {
  const currentDateKey = getCafeDateKey(now);
  const expectedSessionKey = buildChecklistSessionKey(currentDateKey, shift);
  return (
    run.dateKey !== currentDateKey ||
    run.shift !== shift ||
    run.sessionKey !== expectedSessionKey
  );
}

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
  if (run.stations[station].finalizedAt) return run;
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
  if (stationState.finalizedAt) return run;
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
        finalizedAt: stationState.finalizedAt,
      },
    },
  };
}

export function reopenStationChecklist(run: ChecklistRun, station: Station): ChecklistRun {
  return {
    ...run,
    stations: { ...run.stations, [station]: { ...run.stations[station], finalizedAt: null } },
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
