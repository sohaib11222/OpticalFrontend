const statusOptions = ["all", "active", "draft", "archived"] as const;
const stockOptions = ["all", "available", "low", "out"] as const;
const sortOptions = ["name", "newest", "price_asc", "price_desc"] as const;

function pick<T extends string>(values: readonly T[], value: string | null): T {
  return values.find(item => item === value) ?? values[0];
}
function positive(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  return Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
export function readProductFilters(params: URLSearchParams) {
  return {
    search: (params.get("search") ?? "").slice(0, 150),
    status: pick(statusOptions, params.get("status")),
    stock: pick(stockOptions, params.get("stock")),
    sort: pick(sortOptions, params.get("sort")),
    category: positive(params.get("category")),
    page: positive(params.get("page")) ?? 1,
  };
}
export function productGridUrl(grid: boolean, params: URLSearchParams): string {
  const path = grid ? "/products/grid" : "/products";
  const query = params.toString();
  return query ? path + "?" + query : path;
}

export function updateProductFilter(params: URLSearchParams, key: string, value: string | number | null, resetPage = true): URLSearchParams {
  const next = new URLSearchParams(params);
  if (resetPage) next.delete("page");
  if (value === null || value === "" || (key === "page" && value === 1)) next.delete(key);
  else next.set(key, String(value));
  return next;
}
export type PendingProductFilters = { browserLocation: string; query: URLSearchParams };

export function currentProductFilterQuery(pathname: string, search: string, historyKey: string, pending: PendingProductFilters | null): PendingProductFilters {
  const browserLocation = JSON.stringify([pathname, search, historyKey]);
  const query = pending?.browserLocation === browserLocation ? pending.query : new URLSearchParams(search);
  return { browserLocation, query };
}