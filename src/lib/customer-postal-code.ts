export type PostalOrigin = "untouched" | "automatic" | "manual";

export function cityPostalCodes(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((code): code is string => typeof code === "string" && /^\d{5}$/.test(code)))].sort()
    : [];
}

/**
 * The client's desktop reference uses general city CAPs (Milano 20100,
 * Messina 98100). A shared urban postal prefix identifies a provisional
 * city-level value, NOT a street delivery CAP. Never invent a prefix for
 * merged municipalities spanning different postal areas.
 * https://www.poste.it/cap (urban CAP structure; Cesena is a special case)
 */
export function generalCityPostalCode(codes: readonly string[]): string {
  if (codes.length < 2) return "";
  const prefix = codes[0].slice(0, 3);
  if (!/^\d{2}[19]$/.test(prefix) && prefix !== "475") return "";
  return codes.every(code => /^\d{5}$/.test(code) && code.startsWith(prefix))
    ? prefix + "00" : "";
}

/** Only automatic values belong to the city. Even a manually cleared value belongs to the operator. */
export function postalValueForCity(value: string, origin: PostalOrigin, codes: readonly string[]) {
  if (origin === "manual" || (origin === "untouched" && value !== "")) {
    return { value, origin };
  }
  if (codes.length === 1) return { value: codes[0], origin: "automatic" as const };
  if (origin === "automatic" && codes.includes(value)) return { value, origin };
  const general = generalCityPostalCode(codes);
  if (general) return { value: general, origin: "automatic" as const };
  return { value: "", origin: "untouched" as const };
}
