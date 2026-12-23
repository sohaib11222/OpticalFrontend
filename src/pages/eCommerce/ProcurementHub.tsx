import { useEffect } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import Suppliers from "./ProcurementSuppliers";
import PurchaseOrders from "./ProcurementPurchaseOrders";
import StockOperations from "./ProcurementStockOperations";
import SupplierCatalogue from "./SupplierCatalogue";
import { catalogueAccess } from "./supplier-catalogue";

export default function ProcurementHub() {
  const { user } = useSession();
  const { t,language } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const catalogue = catalogueAccess(user?.permissions,user?.role);
  const sections = [
    { id: "suppliers", permission: "suppliers.read", title: "inventoryOps.suppliers" },
    { id: "catalogue", permission: "suppliers.read", title: "catalogue.title" },
    { id: "catalogue-history", permission: "financial.cost", title: "catalogue.history" },
    { id: "orders", permission: "procurement.read", title: "inventoryOps.purchaseOrders" },
    { id: "stock", permission: "stock.read", title: "inventoryOps.stockOperations" },
  ].filter(section => user?.permissions.includes(section.permission) && (section.id !== "catalogue-history" || catalogue.history));
  const requested = params.get("section");
  const active = sections.find(section => section.id === requested) ?? sections[0];
  useEffect(() => {
    if (active?.id !== "stock" || hash !== "#warehouse-transfers") return;
    const scroll = window.requestAnimationFrame(() => {
      document.getElementById("warehouse-transfers")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(scroll);
  }, [active?.id, hash]);
  if (!active) return <p role="alert">{t("inventoryOps.noAccess")}</p>;
  function select(section: string) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set("section", section);
      next.delete("receiptOrder");
      next.delete("warehouseReceive");
      return next;
    });
  }
  return <Tabs value={active.id} onValueChange={select} orientation="vertical">
    <InventoryOperationsFrame current="operations" title={t("inventoryOps.title")} subtitle={t("inventoryOps.subtitle")}
      actions={user?.permissions.includes("procurement.read") && user?.permissions.includes("stock.read") ? <Link className="crm-inventory-command" to="/warehouse/deliveries">{language==="it"?"DDT fornitore in entrata":"Incoming supplier DDT"}</Link> : undefined}
      navigation={<TabsList className="crm-procurement-index crm-procurement-tabs" aria-label={t("inventoryOps.title")}>
        {sections.map(section => <TabsTrigger key={section.id} value={section.id}>{t(section.title)}</TabsTrigger>)}
      </TabsList>}>
      {sections.some(section => section.id === "suppliers") && <TabsContent value="suppliers"><Suppliers /></TabsContent>}
      {catalogue.read && <TabsContent value="catalogue"><SupplierCatalogue /></TabsContent>}
      {catalogue.history && <TabsContent value="catalogue-history"><SupplierCatalogue history /></TabsContent>}
      {sections.some(section => section.id === "orders") && <TabsContent value="orders"><PurchaseOrders /></TabsContent>}
      {sections.some(section => section.id === "stock") && <TabsContent value="stock"><StockOperations /></TabsContent>}
    </InventoryOperationsFrame>
  </Tabs>;
}
