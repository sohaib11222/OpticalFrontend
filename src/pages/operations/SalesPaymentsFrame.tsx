import { Link } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import LanguageToggle from "@/components/LanguageToggle";
import { MountedDialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { UI } from "../../../../contracts/operations/shared";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./sales-payments-desktop.css";

export function salesPaymentUI(base: UI, customerScoped = false): UI {
  return {
    ...base,
    Panel: function SalesPaymentPanel({ title, children, actions }) {
      const { t, language } = useTranslation();
      const { user } = useSession();
      const it = language === "it";
      const can = (key: string) => Boolean(user?.permissions.includes(key));
      return <div className="crm-home crm-sales-payments">
        <div className="crm-home-workbench">
          {!customerScoped && <aside className="crm-home-side">
            <h2 className="crm-home-band">{t("nav.sales")}</h2>
            <nav className="crm-home-side-links" aria-label={it ? "Sezioni vendite" : "Sales sections"}>
              {can("orders.read") && <>
                <Link to="/orders">{t("nav.orders")}</Link>
                <Link to="/orders?status=draft">{it ? "Preventivi (bozze)" : "Quotations (drafts)"}</Link>
              </>}
              <Link to="/payments" aria-current="page">{title}</Link>
              {can("reports.read") && <Link to="/reports/sales">{t("nav.salesReport")}</Link>}
            </nav>
            <section className="crm-home-side-box">
              <h2 className="crm-home-band">{t("home.context")}</h2>
              <p>{user?.shop?.name ?? t("common.dash")}</p>
              <p>{t(it ? "home.italian" : "home.english")}</p>
            </section>
          </aside>}
          <section className="crm-home-center" aria-labelledby="sales-payments-title">
            <h1 id="sales-payments-title" className="crm-home-band"><span aria-hidden="true">{t(customerScoped ? "nav.customers" : "nav.sales")} / </span>{title}</h1>
            <div className="crm-home-content crm-payments-content">{children}</div>
          </section>
          <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
            <h2 className="crm-home-band">{t("desktop.actions")}</h2>
            {actions}
          </aside>
        </div>
      </div>;
    },
    Table: function SalesPaymentTable({ headers, rows }) {
      const { t } = useTranslation();
      return <div className="crm-payment-grid" tabIndex={0} role="region" aria-label={t("ops.payments")}>
        <table>
          <thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {rows.length ? rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)
              : <tr><td colSpan={headers.length}>{t("ops.noRecords")}</td></tr>}
            {Array.from({length: Math.max(0, 4 - Math.max(1, rows.length))}, (_, n) => <tr key={"space" + n} aria-hidden="true">{headers.map((_, i) => <td key={i}/>)}</tr>)}
          </tbody>
        </table>
      </div>;
    },
    Dialog: function SalesPaymentDialog({ title, children, onClose }) {
      return <MountedDialog onDismiss={onClose}>
        <DialogContent className="crm-home crm-payment-dialog max-h-[90vh] overflow-y-auto">
          <DialogHeader className="crm-payment-dialog-title">
            <DialogTitle>{title}</DialogTitle>
            <LanguageToggle />
            <DialogDescription className="sr-only">{title}</DialogDescription>
          </DialogHeader>
          <DialogBody className="crm-payment-dialog-content">{children}</DialogBody>
        </DialogContent>
      </MountedDialog>;
    },
  };
}
