export type PostalOrigin = "untouched" | "automatic" | "manual";

export function cityPostalCodes(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((code): code is string => typeof code === "string" && /^\d{5}$/.test(code)))].sort()
    : [];
}

/** Only automatic values belong to the city. Even a manually cleared value belongs to the operator. */
export function postalValueForCity(value: string, origin: PostalOrigin, codes: readonly string[]) {
  if (origin === "manual" || (origin === "untouched" && value !== "")) {
    return { value, origin };
  }
  if (codes.length === 1) return { value: codes[0], origin: "automatic" as const };
  if (origin === "automatic" && codes.includes(value)) return { value, origin };
  return { value: "", origin: "untouched" as const };
}
