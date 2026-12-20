/** Convenience calculations only; the API retains decimal acuity and ISO dates. */
export function decimalAcuity(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const value = String(raw).trim().replace(",", ".");
  if (!value) return null;
  const fraction = /^(\d+(?:\.\d+)?)\s*\/\s*10$/.exec(value);
  const result = fraction ? Number(fraction[1]) / 10 : /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) ? Number(value) : NaN;
  return Number.isFinite(result) && result >= 0 && result <= 3 ? result : NaN;
}

export function addRecallDays(anchor: string, raw: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || !/^\d+$/.test(raw.trim())) return null;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) return null;
  const date = new Date(anchor + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== anchor) return null;
  date.setUTCDate(date.getUTCDate() + days);
  const result = date.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
}

export function sphereFromAddition(distance: unknown, addition: unknown): number | null {
  if ((typeof distance !== "string" && typeof distance !== "number") ||
      (typeof addition !== "string" && typeof addition !== "number") ||
      !String(distance).trim() || !String(addition).trim()) return null;
  const d = Number(String(distance).replace(",", "."));
  const add = Number(String(addition).replace(",", "."));
  const target = d + add;
  return Number.isFinite(target) && d >= -30 && d <= 30 && add >= 0 && add <= 5 && target >= -30 && target <= 30
    ? Number(target.toFixed(2)) : null;
}
