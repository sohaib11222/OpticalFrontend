export type WarehouseWorkspace = "stock" | "products" | "operations";

export function warehouseAccess(permissions: readonly string[] = []) {
  const has = (permission: string) => permissions.includes(permission);
  return {
    stock: has("stock.read"),
    products: has("products.read"),
    operations: ["suppliers.read", "procurement.read", "stock.read"].some(has),
  };
}

export function warehouseEntry(permissions: readonly string[] = []) {
  return warehouseAccess(permissions).stock ? "/inventory" : "/warehouse";
}

export function warehouseWorkspace(pathname: string): WarehouseWorkspace | undefined {
  const path = pathname.replace(/\/+$/, "");
  if (path === "/inventory/operations") return "operations";
  if (path === "/inventory/labels" || path === "/inventory/import-export" ||
      path === "/product-categories" || path === "/products" ||
      (path.startsWith("/products/") && !/^\/products\/[^/]+\/vista$/.test(path))) return "products";
  if (path === "/inventory" || path === "/warehouse" || path === "/warehouse/lenses" ||
      path === "/warehouse/movements" || path === "/warehouse/outgoing" || path === "/warehouse/deliveries" || path === "/warehouse/entries") return "stock";
  return undefined;
}

export function selectedWarehousePage(pathname: string, search = "") {
  const path = pathname.replace(/\/+$/, "");
  if (/^\/products\/\d+$/.test(path)&&new URLSearchParams(search).get("warehouse")==="1") return "/inventory";
  const workspace = warehouseWorkspace(path);
  if (workspace !== "products") return path;
  if (path === "/product-categories" || path.startsWith("/inventory/")) return path;
  const category = new URLSearchParams(search).get("warehouse_category");
  return "/products" + (category ? "?warehouse_category=" + encodeURIComponent(category) : "");
}
