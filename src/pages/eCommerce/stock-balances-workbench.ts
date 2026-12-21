import type { StockBalance } from "../../../../contracts/commerce";

type StockField = "category" | "location";
export function stockDimension(row: StockBalance, field: StockField) {
  return field === "category" ? row.product?.category : row.location;
}
export function stockOptions(rows: StockBalance[], field: StockField) {
  const options = new Map<number, string>();
  for (const row of rows) {
    const dimension = stockDimension(row, field);
    if (dimension) options.set(dimension.id, dimension.name);
  }
  return [...options].sort(([, a], [, b]) => a.localeCompare(b));
}
export function filterStockPage(rows: StockBalance[], category: string, location: string) {
  return rows.filter(row => (!category || String(stockDimension(row, "category")?.id) === category)
    && (!location || String(stockDimension(row, "location")?.id) === location));
}
export function chooseStockBalance(rows: StockBalance[], selectedId: number | null) {
  return rows.find(row => row.id === selectedId) ?? rows[0];
}
