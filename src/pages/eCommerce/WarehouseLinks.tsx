import { Link, useLocation } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { selectedWarehousePage } from "./warehouse-navigation";
import { supplierCatalogueUrl } from "./supplier-catalogue";
import { warehouseCategories, warehouseCategoryLabel } from "./warehouse-product";

export function WarehouseLinks({ workspace, className = "crm-procurement-index" }: {
  workspace: "stock" | "products"; className?: string;
}) {
  const { user } = useSession();
  const { language, t } = useTranslation();
  const { pathname, search } = useLocation();
  const can = (permission: string) => user?.permissions.includes(permission);
  const it = language === "it";
  const choice = (en: string, italian: string) => it ? italian : en;
  const links: [string, string][] = [];
  if (workspace === "products" && can("products.read")) {
    links.push(["/products", t("nav.products")]);
    links.push(...warehouseCategories.map((key): [string,string] => ["/products?warehouse_category=" + key, warehouseCategoryLabel(key, language)]));
    links.push(["/product-categories", t("nav.categories")]);
    if (can("products.print") || can("stock.print")) links.push(["/inventory/labels", choice("Barcode labels", "Etichette barcode")]);
    if (can("products.write") || can("products.export")) links.push(["/inventory/import-export", choice("Product import and export", "Importazione ed esportazione prodotti")]);
  }
  if (workspace === "stock" && can("stock.read")) {
    links.push(["/inventory", t("products.stockBalances")], ["/warehouse/entries", choice("Stock entries", "Carichi di magazzino")]);
    if (can("products.read")) links.push(["/warehouse/lenses", choice("Lens warehouse search", "Ricerca nel magazzino lenti")]);
    if (can("suppliers.read")) links.push([supplierCatalogueUrl(), t("catalogue.title")]);
    if (can("procurement.read")) links.push(["/warehouse/deliveries", choice("Incoming supplier DDT", "DDT fornitore in entrata")]);
    links.push(["/warehouse/outgoing", choice("Stock outgoing", "Scarico di magazzino")],
      ["/warehouse/movements", choice("Stock movement history", "Storico movimenti")]);
  }
  if (!links.length) return null;
  const candidate = selectedWarehousePage(pathname, search);
  const current = links.some(([to]) => to === candidate) ? candidate
    : workspace === "products" && candidate.startsWith("/products?") ? "/products" : "";
  return <nav className={className} aria-label={workspace === "stock"
    ? choice("Warehouse sections", "Sezioni magazzino") : choice("Products workspace navigation", "Navigazione area prodotti")}>
    {links.map(([to, label]) => <Link key={to} to={to} aria-current={current === to ? "page" : undefined}>{label}</Link>)}
  </nav>;
}
