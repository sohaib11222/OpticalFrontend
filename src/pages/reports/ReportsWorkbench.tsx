import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { CsvExportButton } from "@/components/crm-csv-export";
import { Link } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./reports-workbench.css";

type ExportReport = { caption: string; run: () => void; disabled: boolean };
export function ReportsWorkbench({ current, title, subtitle, refresh, busy, csv, selection, focusFilters, children }: {
  current: "sales" | "analytics"; title: string; subtitle: string; refresh: () => void; busy: boolean;
  csv?: ExportReport; selection?: string; focusFilters: () => void; children: ReactNode;
}) {
  const { t, language } = useTranslation();
  const { user } = useSession();
  const it = language === "it";
  const name = t("nav.reports");
  const sales = user?.permissions.includes("reports.read") && user.permissions.includes("financial.turnover");
  const analytics = user?.permissions.includes("reports.advanced");
  return <div className="crm-home crm-reports">
    <div className="crm-home-workbench">
      <aside className="crm-home-side" aria-label={name}>
        <h2 className="crm-home-band">{name}</h2>
        <nav className="crm-home-side-links" aria-label={it ? "Sezioni report" : "Report sections"}>
          {sales && <Link to="/reports/sales" aria-current={current === "sales" ? "page" : undefined}>{t("nav.salesReport")}</Link>}
          {analytics && <Link to="/reports/analytics" aria-current={current === "analytics" ? "page" : undefined}>{it ? "Analisi" : "Analytics"}</Link>}
          {csv && <CsvExportButton className="crm-report-index-action" onClick={csv.run} disabled={csv.disabled}>{it ? "Esportazioni" : "Exports"}</CsvExportButton>}
        </nav>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p><p>{t(it ? "home.italian" : "home.english")}</p><p>{user?.shop?.timezone ?? "UTC"}</p>
        </section>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
          <button type="button" onClick={focusFilters}>{t("common.search")}</button>
          {current === "sales" && (selection ? <Link to={selection}>{t("home.openSelection")}</Link>
            : <button type="button" disabled>{t("home.openSelection")}</button>)}
          <button type="button" disabled={busy} onClick={refresh}>{t("home.refreshList")}</button>
          <Link to="/dashboard">{t("nav.dashboard")}</Link>
        </section>
      </aside>
      <div className="crm-home-center">
        <h1 className="crm-home-band"><span aria-hidden="true">{name} / </span>{title}</h1>
        <div className="crm-home-content">
          {children}
          <p className="crm-report-note">{subtitle}</p>
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" onClick={refresh} disabled={busy}><RefreshCw aria-hidden="true" />{t("reports.refresh")}</button>
        {csv && <CsvExportButton disabled={csv.disabled} onClick={csv.run}>{csv.caption}</CsvExportButton>}
      </aside>
    </div>
  </div>;
}

export function ReportMetrics({ values }: { values: { label: string; value: string }[] }) {
  return <div className="crm-report-metrics">
    {values.map(metric => <section key={metric.label}>
      <p className="crm-home-band">{metric.label}</p>
      <strong>{metric.value}</strong>
    </section>)}
  </div>;
}

export function ReportPanel({ title, children, ledger = false }: { title: string; children: ReactNode; ledger?: boolean }) {
  return <section className={ledger ? "crm-report-panel crm-report-ledger" : "crm-report-panel"} aria-label={title}>
    <h2 className="crm-home-band">{title}</h2>
    {children}
  </section>;
}
