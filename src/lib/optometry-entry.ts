import { decimalAcuity, sphereFromAddition } from "./clinical-entry.ts";

type Refraction = { sphere?: unknown; cylinder?: unknown; axis?: unknown };

function blank(value: unknown) {
  return value == null || typeof value === "string" && !value.trim();
}

function numericReading(value: unknown) {
  if (blank(value) || typeof value !== "number" && typeof value !== "string") return null;
  const result = Number(String(value).replace(",", "."));
  return Number.isFinite(result) ? result : null;
}

/** The reference pre-fills an empty row from distance after ADD entry.
 * This only suggests values in the draft and does not replace entered readings.
 */
export function optometryAdditionPrefill(distance: Refraction, target: Refraction, addition: unknown): Partial<Record<keyof Refraction, number>> {
  if (!blank(target.sphere)) return {};
  const sphere = sphereFromAddition(distance.sphere, addition);
  if (sphere === null) return {};
  const cylinder = numericReading(distance.cylinder);
  const axis = numericReading(distance.axis);
  return {
    sphere,
    ...(cylinder !== null && cylinder >= -10 && cylinder <= 10 && blank(target.cylinder) ? { cylinder } : {}),
    ...(axis !== null && Number.isInteger(axis) && axis >= 0 && axis <= 180 && blank(target.axis) ? { axis } : {}),
  };
}

export function recallIntervalDays(recorded: string | null | undefined, recall: unknown): number | null {
  const parse = (value: unknown) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? date.valueOf() : null;
  };
  const a = parse(recorded);
  const b = parse(recall);
  if (a === null || b === null) return null;
  const days = (b - a) / 86_400_000;
  return days > 0 ? days : null;
}

/** Display decimal storage in the tenths notation used on the original sheet. */
export function formatClinicalTenths(value: unknown): string {
  const decimal = decimalAcuity(value);
  if (decimal === null) return "";
  if (!Number.isFinite(decimal)) return typeof value === "string" || typeof value === "number" ? String(value) : "";
  return String(Math.round(decimal * 100) / 10) + "/10";
}
