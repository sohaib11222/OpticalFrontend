import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import "../dashboard/eCommerce/home-overview.css";
import "./order-record-workbench.css";

export function OrderField({label, children}: {label: string; children: ReactNode}) {
  return <div className="order-record-field"><span>{label}</span><div>{children}</div></div>;
}

export function OrderRecordFrame({title, actions, children, printable = false}: {
  title: string; actions: ReactNode; children: ReactNode; printable?: boolean;
}) {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const can = (permission: string) => user?.permissions.includes(permission);
  return <div className={`order-record-workbench ${printable ? "order-record-print" : "order-detail-page"}`}>
    <aside className="crm-home-side">
      <h2 className="crm-home-band">{t("nav.sales")}</h2>
      <nav className="crm-home-side-links" aria-label={t("nav.sales")}>
        <Link to="/orders" aria-current="page">{t("nav.orders")}</Link>
        {can("orders.read") && <Link to="/orders?status=draft">{(language === "it" ? "Preventivi (bozze)" : "Quotations (drafts)")}</Link>}
        {can("payments.read") && <Link to="/payments">{t("ops.payments")}</Link>}
        {can("reports.read") && <Link to="/reports/sales">{t("nav.salesReport")}</Link>}
      </nav>
      <section className="crm-home-side-box">
        <h2 className="crm-home-band">{t("home.context")}</h2>
        <p>{user?.shop?.name}</p>
        <p>{t(language === "it" ? "home.italian" : "home.english")}</p>
      </section>
    </aside>
    <section className="order-record-main" aria-labelledby="order-record-title">
      <h1 id="order-record-title" className="crm-home-band">{title}</h1>
      <div className="order-record-content">{children}</div>
    </section>
    <aside className="order-record-actions" aria-label={t("orders.actionsTitle")}>
      <h2 className="crm-home-band">{t("orders.actionsTitle")}</h2>
      <div>{actions}</div>
    </aside>
  </div>;
}

