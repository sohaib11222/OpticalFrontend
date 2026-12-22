import { CrmLoading } from "@/components/ui/crm-loading";
import { useRef, useState, type ReactNode } from "react";
import { useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { ReportMetrics, ReportPanel, ReportsWorkbench } from "./ReportsWorkbench";

type Summary = { currency: string; price_decimals: number; sales_minor: number; reversals_minor: number; net_minor: number };
type Analytics = {
  summary: Summary[];
  products: { product_id?: number; name: string; sku: string; brand: string; units: number; revenue_minor?: number; profit_margin_minor?: number }[];
  brands: { brand: string; revenue_minor: number; units: number }[];
  staff: { name: string; orders: number; revenue_minor: number }[];
  inventory: { product_id: number; sku: string; name: string; category?: string | null; on_hand: number; available: number;
    sold_units: number; turnover: number | null; slow: boolean }[];
  suppliers: { supplier?: string | null; purchase_orders: number; open_orders: number }[];
};
const money = (minor: number, summary: Summary | undefined, language: "it" | "en") => summary
  ? new Intl.NumberFormat(language === "it" ? "it-IT" : "en-GB", {
      style: "currency", currency: summary.currency,
    }).format(minor / 10 ** summary.price_decimals)
  : "-";

type ReportRow = { key: string | number; cells: ReactNode[] };

function AnalysisTable({ title, labels, rows, numeric = [], note }: {
  title: string; labels: string[]; rows: ReportRow[]; numeric?: number[]; note?: string;
}) {
  return <ReportPanel title={title}>
    <div className="crm-report-analysis-table">
      <table aria-label={title}>
        <thead><tr>{labels.map((label, index) => <th scope="col" key={label} className={numeric.includes(index) ? "crm-report-number" : undefined}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.key}>{row.cells.map((cell, index) =>
          <td key={index} className={numeric.includes(index) ? "crm-report-number" : undefined}>{cell}</td>)}</tr>)}
        {Array.from({ length: Math.max(0, 4 - rows.length) }, (_, index) =>
          <tr key={index} aria-hidden="true">{labels.map(label => <td key={label}>&nbsp;</td>)}</tr>)}</tbody>
      </table>
    </div>
    {note && <p className="crm-report-note">{note}</p>}
  </ReportPanel>;
}

export default function AnalyticsReport() {
  const { t, language } = useTranslation();
  const { user } = useSession();
  const can = !!user?.permissions.includes("reports.advanced");
  const canTurnover = !!user?.permissions.includes("financial.turnover");
  const canInventory = !!user?.permissions.includes("stock.read");
  const canProcurement = !!user?.permissions.includes("procurement.read");
  const canMargin = canTurnover && !!user?.permissions.includes("financial.margin") && user.permissions.includes("financial.cost");
  const iso = new Date().toISOString().slice(0, 10);
  const [period, setPeriod] = useState({ from: iso.slice(0, 8) + "01", to: iso });
  const start = useRef<HTMLInputElement>(null);
  const q = useApiResource<Analytics>(can ? "/reports/analytics?" + new URLSearchParams(period) : null);
  const total = q.data?.summary[0];
  const currency = (value?: number) => value === undefined ? "-" : money(value, total, language);
  if (!can) return <p role="alert">{t("statistics.noAccess")}</p>;
  return <ReportsWorkbench current="analytics" title={t("statistics.title")} subtitle={t("statistics.subtitle")}
    refresh={q.reload} busy={q.loading} focusFilters={() => start.current?.focus()}>
    <div className="crm-report-filters crm-report-analytics-filters" role="group" aria-label={language === "it" ? "Filtri di analisi" : "Analytics filters"}>
      <div><label htmlFor="analytics-from">{t("statistics.from")}</label>
        <input type="date" id="analytics-from" ref={start} value={period.from} onChange={e => setPeriod(p => ({ ...p, from: e.target.value }))} /></div>
      <div><label htmlFor="analytics-to">{t("statistics.to")}</label>
        <input type="date" id="analytics-to" value={period.to} onChange={e => setPeriod(p => ({ ...p, to: e.target.value }))} /></div>
    </div>
    {q.error && <p role="alert" className="text-destructive">{t("statistics.loadFailed")}</p>}
    {q.loading && <CrmLoading label={t("reports.loading")} variant={q.data ? "inline" : "panel"} />}
    {canTurnover && <ReportMetrics values={[
      { label: t("statistics.netTurnover"), value: total ? currency(total.net_minor) : "-" },
      { label: t("statistics.sales"), value: total ? currency(total.sales_minor) : "-" },
      { label: t("statistics.reversals"), value: total ? currency(total.reversals_minor) : "-" },
    ]} />}
    <div className="crm-report-analysis-grid" aria-busy={q.loading}>
      <AnalysisTable title={t("statistics.bestSelling")} labels={[t("statistics.product"), t("statistics.brand"), t("statistics.units"), ...(canTurnover ? [t("statistics.revenue")] : []), ...(canMargin ? [t("statistics.grossMargin")] : [])]}
        numeric={[2, 3, 4]} note={canMargin && !canInventory ? t("statistics.marginNote") : undefined} rows={(q.data?.products ?? []).map((product, index) => ({
          key: `${product.product_id}-${index}`,
          cells: [<>{product.name}<p className="text-xs text-muted-foreground">{product.sku}</p></>, product.brand || "-", product.units,
            ...(canTurnover ? [currency(product.revenue_minor)] : []), ...(canMargin ? [currency(product.profit_margin_minor)] : [])],
        }))} />
      {canTurnover && <AnalysisTable title={t("statistics.brands")} labels={[t("statistics.brand"), t("statistics.units"), t("statistics.revenue")]}
        numeric={[1, 2]} rows={(q.data?.brands ?? []).map(brand => ({
          key: brand.brand, cells: [brand.brand, brand.units, currency(brand.revenue_minor)],
        }))} />}
      {canTurnover && <AnalysisTable title={t("statistics.employeePerformance")} labels={[t("statistics.employee"), t("statistics.orders"), t("statistics.revenue")]}
        numeric={[1, 2]} rows={(q.data?.staff ?? []).map((staff, index) => ({
          key: staff.name + "-" + index, cells: [staff.name, staff.orders, currency(staff.revenue_minor)],
        }))} />}
      {canProcurement && <AnalysisTable title={t("statistics.supplierPerformance")} labels={[t("statistics.supplier"), t("statistics.purchaseOrders"), t("statistics.openOrders")]}
        numeric={[1, 2]} rows={(q.data?.suppliers ?? []).map((row, index) => ({
          key: `${row.supplier}-${index}`, cells: [row.supplier || t("statistics.unassigned"), row.purchase_orders, row.open_orders],
        }))} />}
    </div>
    {canInventory && <AnalysisTable title={t("statistics.inventory")} labels={[t("statistics.product"), t("statistics.category"), t("statistics.onHandAvailable"),
      t("statistics.unitsSold"), t("statistics.turnover"), t("statistics.state")]} numeric={[2, 3, 4]} note={canMargin ? t("statistics.marginNote") : undefined}
      rows={(q.data?.inventory ?? []).map(item => ({
        key: item.product_id, cells: [<>{item.name}<p className="text-xs text-muted-foreground">{item.sku}</p></>, item.category || "-",
          `${item.on_hand} / ${item.available}`, item.sold_units, item.turnover ?? "-", item.slow ? t("statistics.slow") : t("statistics.active")],
      }))} />}
  </ReportsWorkbench>;
}
