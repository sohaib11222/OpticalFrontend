export type CashEntry = { id: number; kind: string; direction: "in" | "out"; currency: string; price_decimals: number; amount_minor: number };

export function addDays(date: string, days: number) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function formatHomeDate(date: string, language: string) {
  const day = new Date(date.slice(0, 10) + "T00:00:00Z");
  if (!Number.isFinite(day.getTime())) return date;
  return new Intl.DateTimeFormat(language === "it" ? "it-IT" : "en-GB", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC",
  }).format(day);
}

export function totalReceipts(rows: CashEntry[]) {
  const totals = new Map<string, { currency: string; decimals: number; minor: number }>();
  for (const row of rows) {
    if (row.kind !== "daily_receipt") continue;
    const key = `${row.currency}:${row.price_decimals}`;
    const summary = totals.get(key) ?? { currency: row.currency, decimals: row.price_decimals, minor: 0 };
    summary.minor += (row.direction === "out" ? -1 : 1) * row.amount_minor;
    totals.set(key, summary);
  }
  return [...totals.values()];
}
