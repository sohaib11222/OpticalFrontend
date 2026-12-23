import { Link, Navigate, useLocation } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./inventory-operations-desktop.css";
import { warehouseAccess } from "./warehouse-navigation";
import { supplierCatalogueUrl } from "./supplier-catalogue";

export default function WarehouseEntry() {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const { search, hash } = useLocation();
  const { stock, products, operations } = warehouseAccess(user?.permissions);
  if (stock) return <Navigate to={{pathname: "/inventory", search, hash}} replace />;
  if (!products && !operations) return <p role="alert">{t("inventoryOps.noAccess")}</p>;
  return <section className="crm-home crm-procurement">
    <h1 className="crm-home-band">{t("nav.inventory")}</h1>
    <p className="crm-procurement-note">{language === "it" ? "Seleziona un’area del magazzino." : "Choose a warehouse workspace."}</p>
    <nav className="crm-procurement-index" aria-label={language === "it" ? "Aree del magazzino" : "Warehouse workspaces"}>
      {products && <Link to="/products">{t("nav.products")}</Link>}
      {operations && <Link to="/inventory/operations">{t("inventoryOps.title")}</Link>}
      {user?.permissions.includes("suppliers.read") && <Link to={supplierCatalogueUrl()}>{t("catalogue.title")}</Link>}
    </nav>
  </section>;
}
