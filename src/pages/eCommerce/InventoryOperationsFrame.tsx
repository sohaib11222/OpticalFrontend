import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
  current: "operations" | "balances" | "products";
  title: string;
  subtitle?: string;
  navigation?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const workspaceTitle = t(current === "operations" ? "inventoryOps.title" : current === "products" ? "nav.products" : "nav.inventory");
  return <div className="crm-home crm-procurement">
    <div className="crm-home-workbench">
      <aside className="crm-home-side">
        <h2 className="crm-home-band">{workspaceTitle}</h2>
        {current !== "operations" && <WarehouseLinks workspace={current === "products" ? "products" : "stock"} />}
        {navigation}
        <section className="crm-home-side-box crm-procurement-context">
          <h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p>
          <p>{t(language === "it" ? "home.italian" : "home.english")}</p>
        </section>
      </aside>
      <section className="crm-home-center" aria-label={title}>
        <h1 className="crm-home-band">{current !== "operations" && <span aria-hidden="true">{workspaceTitle} / </span>}{title}</h1>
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
