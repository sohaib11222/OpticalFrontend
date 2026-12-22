import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import CustomerPicker from "@/components/customer-picker";
import { Choice, Paging } from "@/pages/eCommerce/catalog-shared";
import { wallTime } from "../../../../contracts/timezone";
import { amount, type Order, type SalesSummary, type SaleEntry } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import ReportPeriod from "./report-period";
import { ReportMetrics, ReportPanel, ReportsWorkbench } from "./ReportsWorkbench";

type LedgerRow = Omit<SaleEntry, "order"> & {
  order?: (NonNullable<SaleEntry["order"]> & { customer_snapshot?: Order["customer_snapshot"] }) | null;
};
const metricKeys = ["dashboard.series.sales", "dashboard.series.reversals", "dashboard.series.net"] as const;

export default function SalesReport() {
  const { user } = useSession();
  const { t, language, translateError, formatDateTime } = useTranslation();
  const [params] = useSearchParams();
  const zone = user?.shop?.timezone ?? "UTC";
  const today = wallTime(new Date().toISOString(), zone).slice(0, 10);
  const [period, setPeriod] = useState({
    from: params.get("from") ?? today.slice(0, 8) + "01",
    to: params.get("to") ?? today,
  });
  const [page, setPage] = useState(1);
  const [customer, setCustomer] = useState<number | null>(null);
  const [kind, setKind] = useState("all");
  const [selectedId, setSelectedId] = useState<number>();
  const [exportError, setExportError] = useState("");
  const [busy, setBusy] = useState(false);
  const filters = useRef<HTMLDivElement>(null);
  const canRead = !!user?.permissions.includes("reports.read") && user.permissions.includes("financial.turnover");
  const canBrowseCustomers = !!user?.permissions.includes("customers.read");
  const canExport = canRead && !!user?.permissions.includes("reports.export");
  const query = new URLSearchParams({ ...period, page: String(page) });
  if (customer) query.set("customer_id", String(customer));
  if (kind !== "all") query.set("kind", kind);
  const r = useApiResource<{ summary: SalesSummary[]; entries: Page<LedgerRow> }>(
    canRead ? "/reports/sales?" + query : null,
  );
  const download = async () => {
    if (!canExport || busy || r.loading || !r.data) return;
    setBusy(true);
    setExportError("");
    try {
      const response = await api.download("/reports/sales/export?" + query);
      if (!response.ok) {
        const e = await response.json();
        throw new Error(e.message || t("reports.exportFailed"));
      }
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "sales-" + period.from + "-" + period.to + ".csv";
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setExportError(e instanceof Error ? translateError(e.message) : t("reports.exportFailed"));
    } finally { setBusy(false); }
  };
  const changeFilter = () => { setSelectedId(undefined); setPage(1); setExportError(""); };
  const rows = r.data?.entries.data ?? [];
  const selected = rows.find(row => row.id === selectedId) ?? rows[0];
  const dash = t("common.dash");
  const headings = [t("reports.postedIn", { zone }), t("nav.orders"), t("nav.customers"), t("common.actor"), t("common.amount"), t("reports.entryType"), t("common.reason")];
  if (!canRead) return <p role="alert">{language === "it" ? "Non hai il permesso di visualizzare i report di vendita." : "You do not have permission to view sales reports."}</p>;
  return <ReportsWorkbench current="sales" title={t("nav.salesReport")} subtitle={t("reports.subtitle")}
    refresh={r.reload} busy={r.loading}
    focusFilters={() => filters.current?.querySelector<HTMLInputElement>("input")?.focus()}
    selection={selected && user?.permissions.includes("orders.read") ? "/orders/" + selected.order_id : undefined}
    csv={canExport ? { caption: t("reports.export"), run: () => void download(), disabled: busy || r.loading || !r.data } : undefined}>
    <div className="crm-report-filters" ref={filters} role="group" aria-label={language === "it" ? "Filtri del report" : "Report filters"}>
      <ReportPeriod value={period} zone={zone} onChange={v => { setPeriod(v); changeFilter(); }} />
      <Choice label={t("reports.entryType")} value={kind}
        options={[["all", t("reports.allEntries")], ["sale", t("dashboard.series.sales")], ["reversal", t("dashboard.series.reversals")]]}
        onChange={v => { setKind(v); changeFilter(); }} />
      {canBrowseCustomers && <div className="crm-report-customer">
        <CustomerPicker id="report-customer" value={customer} onChange={v => { setCustomer(v); changeFilter(); }} />
      </div>}
    </div>
    {(r.error || exportError) && <p role="alert" className="text-destructive">{r.error ? translateError(r.error) : exportError}</p>}
    <div className="crm-loading-slot">{r.loading && <CrmLoading label={t("reports.loading")} />}</div>
    {r.data?.summary.length ? r.data.summary.map(summary => <ReportMetrics key={summary.currency} values={metricKeys.map((key, index) => ({
      label: t(key),
      value: amount(Number([summary.sales_minor, summary.reversals_minor, summary.net_minor][index]), summary.currency, summary.price_decimals),
    }))} />) : <ReportMetrics values={metricKeys.map(key => ({ label: t(key), value: dash }))} />}
    <ReportPanel title={t("reports.postedEntries")} ledger>
      <div className="crm-report-ledger-scroll">
        <table aria-label={t("reports.postedEntries")} aria-busy={r.loading}>
          <thead><tr>{headings.map((heading, index) => <th key={heading} scope="col" className={index === 4 ? "crm-report-number" : undefined}>{heading}</th>)}</tr></thead>
          <tbody>
                {r.loading && !(rows.length) && <CrmLoadingRows columns={headings.length} rows={10} />}
            {rows.map(row => {
              const snapshot = row.order?.customer_snapshot;
              const customerName = [snapshot?.first_name, snapshot?.last_name].filter(Boolean).join(" ") || dash;
              return <tr key={row.id} onClick={() => setSelectedId(row.id)} className={selected?.id === row.id ? "is-selected" : undefined}>
                <td><button type="button" aria-pressed={selected?.id === row.id} onClick={() => setSelectedId(row.id)}>{formatDateTime(row.created_at, zone)}</button></td>
                <td>{user?.permissions.includes("orders.read") ? <Link to={"/orders/" + row.order_id}>{row.order?.number ?? "#" + row.order_id}</Link> : row.order?.number ?? "#" + row.order_id}</td>
                <td>{customerName}</td><td>{row.actor?.name ?? dash}</td>
                <td className="crm-report-number">{row.kind === "reversal" ? "-" : ""}{amount(row.amount_minor, row.currency, row.price_decimals)}</td>
                <td>{t("status." + row.kind)} #{row.id}</td>
                <td className="whitespace-pre-wrap">{row.reason || t("reports.orderFulfilled")}</td>
              </tr>;
            })}
            {!r.loading && !r.error && !rows.length && <tr><td colSpan={headings.length}>{t("reports.noEntries")}</td></tr>}
            {(!r.loading || rows.length > 0) && Array.from({ length: Math.max(0, 10 - Math.max(rows.length, r.loading ? 0 : 1)) }, (_, index) =>
              <tr key={index} aria-hidden="true">{headings.map(heading => <td key={heading}>&nbsp;</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </ReportPanel>
    <div className="crm-report-pager"><Paging data={r.data?.entries ?? null} page={page} loading={r.loading}
      onChange={p => { setSelectedId(undefined); setPage(p); }} /></div>
    <p className="crm-report-note">{t("reports.footnote")}</p>
  </ReportsWorkbench>;
}
