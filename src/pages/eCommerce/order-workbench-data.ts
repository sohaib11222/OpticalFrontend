import type { Order } from "../../../../contracts/commerce";

export function orderStatus(value: string | null): Order["status"] | "all" {
  return value === "draft" || value === "confirmed" || value === "fulfilled" || value === "cancelled" || value === "reversed"
    ? value : "all";
}

export function ordersInVisibleDates<T extends { created_at: string }>(
  rows: T[], from: string, to: string, localDate: (value: string) => string,
): T[] {
  if (!from && !to) return rows;
  if (from && to && from > to) return [];
  return rows.filter(row => {
    const day = localDate(row.created_at);
    return (!from || day >= from) && (!to || day <= to);
  });
}

export function selectedOrder<T extends { id: number }>(rows: T[], id: number | null): T | undefined {
  return rows.find(row => row.id === id) ?? rows[0];
}
