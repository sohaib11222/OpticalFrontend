import { Link, useLocation } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";

const categories = [
  ["optical_frames", "Optical frames", "Montature da vista"],
  ["sunglasses", "Sunglasses", "Occhiali da sole"],
  ["ophthalmic_lenses", "Ophthalmic lenses", "Lenti oftalmiche"],
  ["contact_lenses", "Contact lenses", "Lenti a contatto"],
  ["contact_lens_solutions", "Contact lens solutions", "Soluzioni per lenti a contatto"],
  ["accessories_spare_parts", "Accessories and spare parts", "Accessori e ricambi"],
  ["other_products", "Other products", "Altri prodotti"],
] as const;

export function WarehouseLinks() {
  const { user } = useSession();
  const { language } = useTranslation();
  const current = useLocation();
  const can = (p: string) => user?.permissions.includes(p);
  const links: [string, string, string][] = [];
  if (can("products.read")) {
    if (can("stock.read")) links.push(["/warehouse/lenses", "Lens warehouse search", "Ricerca nel magazzino lenti"]);
    links.push(...categories.map(([key, en, it]): [string, string, string] => ["/products?warehouse_category=" + key, en, it]));
    if (can("products.print") || can("stock.print")) links.push(["/inventory/labels", "Barcode label printing", "Stampa etichette a codice a barre"]);
    if (can("products.write") || can("products.export")) links.push(["/inventory/import-export", "Product import and export", "Importazione ed esportazione"]);
  }
  if (can("procurement.read")) links.push(["/inventory/operations?section=orders&warehouseReceive=1", "Stock receiving", "Carico di magazzino"]);
  if (can("stock.read")) links.push(
    ["/warehouse/outgoing", "Stock outgoing", "Scarico di magazzino"],
    ["/warehouse/movements", "Stock movement history", "Storico movimenti"],
    ["/inventory/operations?section=stock#warehouse-transfers", "Stock transfers", "Trasferimenti di magazzino"],
  );
  // The connected channel remains in its established permission/entitlement workflow.
  if (can("integrations.read")) links.push(["/integrations/vista", "Channels: Vista Express", "Canali: Vista Express"]);
  const active = (to: string) => {
    const [url, hash] = to.split("#");
    const [path, search] = url.split("?");
    const currentParams = new URLSearchParams(current.search);
    return path === current.pathname &&
      (!hash || current.hash === "#" + hash) &&
      Array.from(new URLSearchParams(search)).every(([key,value]) => currentParams.get(key) === value);
  };
  if (!links.length) return null;
  return <nav className="crm-procurement-index" aria-label={language === "it" ? "Strumenti del magazzino" : "Warehouse tools"}>
    {links.map(([to,en,it]) => <Link key={to} to={to} aria-current={active(to) ? "page" : undefined}>{language === "it" ? it : en}</Link>)}
  </nav>;
}


