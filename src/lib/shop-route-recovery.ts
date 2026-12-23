/** Fixed in-app destinations only. Never navigate a wildcard path, an arbitrary
 * history entry, a persisted signed-in location, or untrusted query/hash data. */
export type ShopRecoveryContext = { lastRecoveryPath: string | null };
type PermissionCheck = (permissions: readonly string[]) => boolean;
type Recovery = { to: string; label: string; canAccess: PermissionCheck };
const has = (...required: string[]): PermissionCheck => p => required.every(key => p.includes(key));
const any = (...required: string[]): PermissionCheck => p => required.some(key => p.includes(key));
const operations = any("suppliers.read", "procurement.read", "stock.read");
const home = any("reports.read", "operations.read");
const accounting: PermissionCheck = p => p.includes("financial.accounting") &&
  any("accounting.read", "fiscal.read", "compliance.read")(p);
const endpoints: ReadonlyArray<Recovery & { prefixes?: readonly string[] }> = [
  { to:"/account/security", label:"nav.accountSecurity", canAccess:()=>true },
  { to:"/customer-imports", label:"nav.customerImports", canAccess:has("imports.read") },
  { to:"/customer-workspace", label:"nav.customers", prefixes:["/customers"], canAccess:has("customers.read") },
  { to:"/inventory/operations", label:"inventoryOps.title", canAccess:operations },
  { to:"/inventory/labels", label:"nav.products", canAccess:p=>has("products.read")(p)&&any("products.print","stock.print")(p) },
  { to:"/inventory/import-export", label:"nav.products", canAccess:p=>has("products.read")(p)&&any("products.write","products.export")(p) },
  { to:"/inventory", label:"nav.inventory", prefixes:["/warehouse"], canAccess:has("stock.read") },
  { to:"/warehouse", label:"nav.inventory", canAccess:any("products.read","suppliers.read","procurement.read") },
  { to:"/products", label:"nav.products", prefixes:["/product-categories"], canAccess:has("products.read") },
  { to:"/orders", label:"nav.orders", canAccess:has("orders.read") },
  { to:"/payments", label:"ops.payments", canAccess:has("payments.read") },
  { to:"/agenda", label:"nav.calendar", canAccess:has("agenda.read") },
  { to:"/laboratory", label:"nav.laboratory", canAccess:has("laboratory.read") },
  { to:"/documents", label:"nav.documents", canAccess:p=>has("files.read")(p)||has("procurement.read")(p)||has("financial.accounting")(p)&&any("accounting.read","fiscal.read")(p) },
  { to:"/reports/sales", label:"nav.reports", canAccess:has("reports.read","financial.turnover") },
  { to:"/reports/analytics", label:"nav.statistics", canAccess:has("reports.advanced") },
  { to:"/integrations/vista", label:"nav.vista", canAccess:has("integrations.read") },
  { to:"/administration", label:"nav.administration", canAccess:accounting },
  { to:"/shop/settings", label:"nav.shopSettings", canAccess:has("shop.view") },
  { to:"/support", label:"desktop.support", canAccess:has("support.read") },
  { to:"/employees", label:"ops.employees", canAccess:has("employees.read") },
  { to:"/activity", label:"ops.audit", canAccess:has("audit.read") },
  { to:"/communications", label:"ops.communications", canAccess:has("communications.read") },
  { to:"/reminders", label:"ops.reminders", canAccess:has("reminders.read") },
  { to:"/followups", label:"ops.followups", canAccess:has("followups.read") },
  { to:"/dashboard", label:"nav.home", prefixes:["/operations"], canAccess:home },
];
const canSee = (entry: Recovery, permissions: readonly string[]) => entry.canAccess(permissions);
export function recoveryDestination(pathname: string, permissions: readonly string[] = []): { to: string; label: string } | null {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return null;
  const path = pathname.toLowerCase();
  const matches = (prefix: string) => path === prefix || path.startsWith(prefix + "/");
  if (/^\/products\/[^/]+\/vista(?:\/|$)/.test(path)) {
    return has("integrations.read")(permissions) ? { to:"/integrations/vista", label:"nav.vista" } : null;
  }
  const entry = endpoints.find(candidate => (matches(candidate.to) || candidate.prefixes?.some(matches)) && canSee(candidate, permissions));
  return entry ? { to: entry.to, label: entry.label } : null;
}
export function recoveryHome(permissions: readonly string[] = []) {
  return home(permissions) ? "/dashboard" : "/";
}
const exactBackLandings: ReadonlyArray<{ to:string; canAccess:PermissionCheck }> = [
  ...endpoints,
  { to:"/", canAccess:()=>true },
  { to:"/customers", canAccess:has("customers.read") },
  { to:"/products/grid", canAccess:has("products.read") },
  { to:"/product-categories", canAccess:has("products.read") },
  { to:"/warehouse/lenses", canAccess:has("stock.read","products.read") },
  { to:"/warehouse/movements", canAccess:has("stock.read") },
  { to:"/warehouse/outgoing", canAccess:has("stock.read") },
  { to:"/warehouse/deliveries", canAccess:has("stock.read","procurement.read") },
  { to:"/warehouse/entries",canAccess:has("stock.read") },
  { to:"/administration/documents",canAccess:has("financial.accounting","accounting.read") },
  { to:"/administration/supplier-schedule",canAccess:has("financial.accounting","financial.cost","accounting.read") },
];
export function safeRecoveryBack(pathname: string | null | undefined, permissions: readonly string[] = []) {
  if (!pathname?.startsWith("/") || pathname.startsWith("//") || /[\\?#]/.test(pathname)) return null;
  const exact = pathname.replace(/\/+$/, "") || "/";
  return exactBackLandings.find(item=>item.to===exact && item.canAccess(permissions))?.to ?? null;
}
