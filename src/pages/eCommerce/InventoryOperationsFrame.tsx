import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./inventory-operations-desktop.css";
import { WarehouseLinks } from "./WarehouseLinks";

const InventoryActionTarget = createContext<HTMLElement | null>(null);

export function InventoryActions({ children }: { children: ReactNode }) {
  const target = useContext(InventoryActionTarget);
  return target ? createPortal(children, target) : <>{children}</>;
}

export function InventoryOperationsFrame({ current, title, subtitle, navigation, children, actions }: {
  current: "operations" | "balances";
  title: string;
  subtitle?: string;
  navigation?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { user } = useSession();
  const { pathname } = useLocation();
  const { t, language } = useTranslation();
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const stock = user?.permissions.includes("stock.read");
  const products = user?.permissions.includes("products.read");
  const operations = user?.permissions.some(key => ["suppliers.read", "procurement.read", "stock.read"].includes(key));
  return <div className="crm-home crm-procurement">
    <div className="crm-home-workbench">
      <aside className="crm-home-side">
        <h2 className="crm-home-band">{t("nav.inventory")}</h2>
        <nav className="crm-procurement-index" aria-label={language === "it" ? "Sezioni magazzino" : "Warehouse sections"}>
          {products && <>
            <Link to="/products">{t("nav.products")}</Link>
            <Link to="/product-categories">{t("nav.categories")}</Link>
          </>}
          {stock && <Link to="/inventory" aria-current={pathname === "/inventory" ? "page" : undefined}>{t("products.stockBalances")}</Link>}
          {current === "balances" && operations && <Link to="/inventory/operations">{t("inventoryOps.title")}</Link>}
        </nav>
        <WarehouseLinks />
        {navigation}
        <section className="crm-home-side-box crm-procurement-context">
          <h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p>
          <p>{t(language === "it" ? "home.italian" : "home.english")}</p>
        </section>
      </aside>
      <section className="crm-home-center" aria-label={title}>
        <h1 className="crm-home-band"><span aria-hidden="true">{t("nav.inventory")} / </span>{title}</h1>
        <div className="crm-home-content crm-procurement-content">
          {subtitle && <p className="crm-procurement-note">{subtitle}</p>}
          <InventoryActionTarget.Provider value={target}>{children}</InventoryActionTarget.Provider>
        </div>
      </section>
      <aside className="crm-home-actions crm-procurement-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        {actions}
        <div ref={setTarget} />
      </aside>
    </div>
  </div>;
}
