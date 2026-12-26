import type { HomeSummary, HomeShiftProgress, HomeStationProgress } from "@/types/ops";
import type { OpsAction } from "./ops-actions";

export const HISTORY_PAGE_SIZE = 200;
export const MAX_OPS_BYTES = 128 * 1024;

type RecordValue = Record<string, unknown>;
export function isRecord(value: unknown): value is RecordValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, max: number, required = false): value is string {
  return typeof value === "string" && value.length <= max && !value.includes("\u0000") &&
    (!required || value.trim().length > 0);
}
// Match silvestre.canonical_catalog_id; do not normalize an identifier before lookup.
export function isCatalogIdentifier(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() &&
    /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}
const identifier = isCatalogIdentifier;
const optional = (value: unknown, check: (v: unknown) => boolean) => value === undefined || check(value);
// Preserve existing safe Unicode slugs while rejecting path separators and traversal.
const slug = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 120 &&
  value === value.trim() && value !== "." && value !== ".." && !/[\u0000-\u001f\u007f/\\?#%]/.test(value);
const shift = (value: unknown) => value === "apertura" || value === "cierre";
const station = (value: unknown) => value === "barra" || value === "cocina";
const category = (value: unknown) => typeof value === "string" &&
  ["barra", "recetas-y-emplatado", "mise-en-place", "elaboraciones", "limpieza-y-procedimientos"].includes(value);
const fields = (value: RecordValue, names: string[]) => Object.keys(value).every(key => names.includes(key));
const dateTime = (value: unknown): value is string => typeof value === "string" && value.length <= 64 && Number.isFinite(Date.parse(value));
const strings = (value: unknown, maxCount: number, maxLength: number) =>
  Array.isArray(value) && value.length <= maxCount && value.every(entry => text(entry, maxLength));

function item(value: unknown): boolean {
  return isRecord(value) && identifier(value.id) && shift(value.shift) && station(value.station) &&
    text(value.title, 200, true) && optional(value.notes, v => text(v, 4000)) &&
    typeof value.order === "number" && Number.isSafeInteger(value.order) && value.order >= 1 && value.order <= 10000 &&
    typeof value.required === "boolean";
}

function mediaUrl(value: unknown): boolean {
  if (value === null) return true;
  if (!text(value, 2000, true) || /[\u0000-\u0020\\]/.test(value)) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; }
}

function recipe(p: RecordValue): boolean {
  const media = p.media, note = p.statusNote;
  return fields(p, ["id","creationId","expectedUpdatedAt","slug","title","category","summary","media","ingredients","steps","statusNote"]) &&
    optional(p.id, identifier) && optional(p.creationId, identifier) && !(p.id && p.creationId) &&
    optional(p.expectedUpdatedAt, dateTime) && slug(p.slug) && text(p.title, 200, true) && category(p.category) &&
    text(p.summary, 4000) && isRecord(media) && fields(media, ["url","alt","caption"]) &&
    mediaUrl(media.url) && text(media.alt, 500) && optional(media.caption, v => text(v, 1000)) &&
    isRecord(note) && fields(note, ["label","body","updatedAt"]) && text(note.label, 150, true) &&
    text(note.body, 4000) && dateTime(note.updatedAt) &&
    Array.isArray(p.ingredients) && p.ingredients.length <= 200 && p.ingredients.every(i =>
      isRecord(i) && fields(i, ["id","name","quantity","unit"]) && identifier(i.id) && text(i.name, 200, true) &&
      text(i.quantity, 100) && text(i.unit, 100)) && strings(p.steps, 200, 4000);
}

function calibration(p: RecordValue): boolean {
  return fields(p, ["id","expectedUpdatedAt","name","coffeeOrigin","ratio","metrics","workflowSteps","notes"]) &&
    identifier(p.id) && dateTime(p.expectedUpdatedAt) && text(p.name, 200, true) && text(p.coffeeOrigin, 500) &&
    text(p.ratio, 100, true) && text(p.notes, 4000) && strings(p.workflowSteps, 100, 4000) &&
    Array.isArray(p.metrics) && p.metrics.length === 4 && p.metrics.every(m =>
      isRecord(m) && fields(m, ["key","label","target","unit","tolerance"]) &&
      ["dose","yield","time","temperature"].includes(String(m.key)) && text(m.label, 100, true) &&
      text(m.target, 100, true) && text(m.unit, 100) && optional(m.tolerance, v => text(v, 100))) &&
    new Set(p.metrics.map(m => m.key)).size === 4;
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function homeStation(value: unknown): value is HomeStationProgress {
  return isRecord(value) && fields(value, ["done", "total", "finalized"]) &&
    count(value.done) && count(value.total) && value.done <= value.total &&
    typeof value.finalized === "boolean";
}

function homeShift(value: unknown): value is HomeShiftProgress {
  if (!isRecord(value) || !fields(value, ["done", "total", "nextTitle", "stations"]) ||
      !count(value.done) || !count(value.total) ||
      !isRecord(value.stations) || !fields(value.stations, ["barra", "cocina"]) ||
      !homeStation(value.stations.barra) || !homeStation(value.stations.cocina)) return false;
  const { barra, cocina } = value.stations;
  return value.done === barra.done + cocina.done && value.total === barra.total + cocina.total &&
    (value.done === value.total ? value.nextTitle === null : typeof value.nextTitle === "string" && value.nextTitle.trim().length > 0);
}

export function isHomeSummary(value: unknown): value is HomeSummary {
  if (!isRecord(value) || !fields(value, ["apertura", "cierre", "calibration", "kitchenRecipeCount"]) ||
      !homeShift(value.apertura) || !homeShift(value.cierre) || !count(value.kitchenRecipeCount)) return false;
  const spec = value.calibration;
  return spec === null || (isRecord(spec) && fields(spec, ["ratio", "metrics"]) &&
    typeof spec.ratio === "string" && Array.isArray(spec.metrics) && spec.metrics.length === 4 &&
    spec.metrics.every(metric => isRecord(metric) && fields(metric, ["key", "target", "unit"]) &&
      typeof metric.key === "string" && ["dose", "yield", "time", "temperature"].includes(metric.key) &&
      typeof metric.target === "string" && typeof metric.unit === "string") &&
    new Set(spec.metrics.map(metric => metric.key)).size === 4);
}

export function validateOpsPayload(action: OpsAction, p: RecordValue): string | null {
  let valid = true;
  switch (action) {
    case "getHomeSummary": valid = fields(p, []); break;
    case "saveStaffMember": valid = text(p.name, 120, true) && optional(p.previousName, v => text(v, 120, true)); break;
    case "deleteStaffMember": valid = text(p.name, 120, true); break;
    case "saveChecklistItem":
      valid = fields(p, ["id","creationId","expected","shift","station","title","notes","order","required"]) &&
        optional(p.id, identifier) && optional(p.creationId, identifier) && !(p.id && p.creationId) &&
        item({ ...p, id: p.id ?? p.creationId ?? "new" }) && (!p.id || item(p.expected)); break;
    case "deleteChecklistItem": valid = identifier(p.id) && item(p.expected); break;
    case "saveRecipe": valid = recipe(p) && (!p.id || dateTime(p.expectedUpdatedAt)); break;
    case "deleteRecipe": valid = identifier(p.id) && dateTime(p.expectedUpdatedAt); break;
    case "saveCalibrationSpec": valid = calibration(p); break;
    case "getRecipeBySlug": valid = slug(p.slug); break;
    case "listRecipes": valid = optional(p.category, category); break;
    case "listChecklistItems": valid = optional(p.shift, shift) && optional(p.station, station); break;
    case "getChecklistView": case "getChecklistRun": case "resetChecklistRun": valid = shift(p.shift); break;
    case "saveChecklistRun": {
      const run = p.run;
      valid = optional(p.station, station) && isRecord(run) && shift(run.shift) && isRecord(run.stations) &&
        ["barra","cocina"].every(key => {
          const state = (run.stations as RecordValue)[key];
          return isRecord(state) && text(state.responsibleName, 120) && Array.isArray(state.checkedItemIds) && state.checkedItemIds.length <= 1000 && state.checkedItemIds.every(identifier) &&
            (state.finalizedAt === null || dateTime(state.finalizedAt)) && identifier(state.revision);
        });
      break;
    }
    case "listHistory": valid = dateTime(p.start) && dateTime(p.end) &&
      Date.parse(p.end) > Date.parse(p.start) && Date.parse(p.end) - Date.parse(p.start) <= 32 * 86400000 &&
      (p.offset === undefined || typeof p.offset === "number" && Number.isInteger(p.offset) && p.offset >= 0 && p.offset <= 100000); break;
  }
  if (valid) return null;
  switch (action) {
    case "saveRecipe": case "getRecipeBySlug":
      return "Ficha inválida. Comprueba el identificador de enlace, título, categoría, imagen e ingredientes.";
    case "saveChecklistItem": return "Tarea inválida. Comprueba título (máx. 200 caracteres), notas, turno, estación y orden.";
    case "saveStaffMember": case "deleteStaffMember": return "Nombre inválido (máx. 120 caracteres).";
    case "saveCalibrationSpec": return "Calibración inválida. Comprueba los cuatro indicadores, sus valores y los campos obligatorios.";
    case "listHistory": return "Intervalo de historial inválido. Selecciona un máximo de 32 días.";
    default: return "Datos inválidos. Revisa los campos y sus límites.";
  }
}
