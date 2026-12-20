import { type ReactNode } from "react";
import { CalendarDays, FlaskConical, RefreshCw, ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource, type ResourceLoader } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import type { Appointment } from "../../../../../contracts/agenda";
import type { LaboratoryJob } from "../../../../../contracts/commerce";
import type { Page, Overview } from "../../../../../contracts/operations/types";
import { wallTime } from "../../../../../contracts/timezone";
import { addDays, formatHomeDate, totalReceipts, type CashEntry } from "./home-data";
import "./home-overview.css";

const homeLinks = [
  ["ops.daily", "/operations", "operations.read"],
  ["ops.communications", "/communications", "communications.read"],
  ["ops.reminders", "/reminders", "reminders.read"],
  ["ops.followups", "/followups", "followups.read"],
  ["ops.employees", "/employees", "employees.read"],
  ["ops.audit", "/activity", "audit.read"],
  ["desktop.support", "/support", "support.read"],
] as const;

const actionLinks = [
  ["home.agenda", "/agenda", "agenda.read", CalendarDays],
  ["nav.orders", "/orders", "orders.read", ShoppingCart],
  ["nav.laboratory", "/laboratory", "laboratory.read", FlaskConical],
] as const;

const loadLaboratory: ResourceLoader<{ rows: LaboratoryJob[]; ready: number }> = async (path, signal) => {
  const [ready, ...active] = await Promise.all(["ready", "ordered", "in_progress", "quality_control"].map(status =>
    api.request<Page<LaboratoryJob>>(`${path}?status=${status}&per_page=6`, { signal })));
  const rows = [ready, ...active].flatMap(list => list.data).sort((a, b) => (a.expected_on ?? "9999").localeCompare(b.expected_on ?? "9999") || b.id - a.id).slice(0, 6);
  return { rows, ready: ready.total };
};

const loadReceipts: ResourceLoader<ReturnType<typeof totalReceipts>> = async (path, signal) => {
  const first = await api.request<Page<CashEntry>>(path, { signal });
  const rows = [...first.data];
  for (let page = 2; page <= first.last_page; page++) {
    const next = await api.request<Page<CashEntry>>(`${path}&page=${page}`, { signal });
    rows.push(...next.data);
  }
  const unique = new Map(rows.map(row => [row.id, row]));
  if (unique.size !== first.total) throw new Error("Receipt entries changed during refresh.");
  return totalReceipts([...unique.values()]);
};

type FetchState = { loading: boolean; error: string };
type Row = { key: string | number; cells: ReactNode[]; highlight?: boolean };

function HomeGrid({ title, headers, rows, state }: {
  title: string; headers: string[]; rows: Row[]; state: FetchState;
}) {
  const { t } = useTranslation();
  const notice = state.error ? t("home.loadFailed") : state.loading ? t("dashboard.loading") : !rows.length ? t("ops.noRecords") : null;
  const filled = Math.max(rows.length, notice ? 1 : 0);
  return <section className="crm-home-grid">
    <h2 className="crm-home-band">{title}</h2>
    <div className="crm-home-grid-scroll">
      <table aria-label={title}>
        <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {rows.map(row => <tr key={row.key} className={row.highlight ? "crm-home-highlight" : undefined}>{row.cells.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}
          {notice && <tr><td colSpan={headers.length}><span role={state.error ? "alert" : "status"}>{notice}</span></td></tr>}
          {Array.from({ length: Math.max(0, 6 - filled) }, (_, i) => <tr key={`blank-${i}`} aria-hidden="true">{headers.map(header => <td key={header}>&nbsp;</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}

export type HomePeriod = { from: string; to: string };

export function HomeOverview({ children, period, setPeriod, refreshReports, reportsBusy }: {
  children: ReactNode;
  period?: HomePeriod;
  setPeriod?: (value: HomePeriod) => void;
  refreshReports?: () => void;
  reportsBusy?: boolean;
}) {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const can = (permission: string) => !!user?.permissions.includes(permission);
  const zone = user?.shop?.timezone ?? "UTC";
  const today = wallTime(new Date().toISOString(), zone).slice(0, 10);
  const shopName = user?.shop?.name ?? t("common.dash");
  const dash = t("common.dash");
  const day = (value: string) => formatHomeDate(value, language);
  const dates = new URLSearchParams({ from: today, to: today });
  const agenda = useApiResource<{ data: Appointment[] }>(can("agenda.read") ? "/appointments?" + new URLSearchParams({ from: today, to: addDays(today, 1) }) : null);
  const jobs = useApiResource(can("laboratory.read") ? "/laboratory-jobs" : null, undefined, loadLaboratory);
  const ops = useApiResource<Overview>(can("operations.read") ? "/operations" : null);
  const receipts = useApiResource(can("accounting.read") ? "/administration/cash-movements?" + dates : null, undefined, loadReceipts);
  const refresh = () => {
    if (can("agenda.read")) agenda.reload();
    if (can("laboratory.read")) jobs.reload();
    if (can("operations.read")) ops.reload();
    if (can("accounting.read")) receipts.reload();
    refreshReports?.();
  };
  const busy = reportsBusy || (can("agenda.read") && agenda.loading) || (can("laboratory.read") && jobs.loading) ||
    (can("operations.read") && ops.loading) || (can("accounting.read") && receipts.loading);
  const appointmentRows = agenda.data?.data ?? [];
  const preset = !period || (period.from === today && period.to === today) ? "today"
    : period.from === today.slice(0, 8) + "01" && period.to === today ? "month" : "custom";
  const cashFormat = (minor: number, currency: string, decimals?: number) => {
    const formatter = new Intl.NumberFormat(language === "it" ? "it-IT" : "en-GB", { style: "currency", currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return formatter.format(minor / 10 ** (decimals ?? 0));
  };
  const todayReceipts = receipts.data?.length
    ? receipts.data.map(x => cashFormat(x.minor, x.currency, x.decimals)).join(" · ")
    : receipts.data ? (user?.shop?.currency ? cashFormat(0, user.shop.currency) : "0") : dash;
  return <div className="crm-home">
    <div className="crm-home-workbench">
      <aside className="crm-home-side" aria-label={t("nav.home")}>
        <h2 className="crm-home-band">{t("nav.home")}</h2>
        <div className="crm-home-side-links">
          <Link to="/dashboard" aria-current="page">{t("home.overview")}</Link>
          {homeLinks.filter(([, , permission]) => can(permission)).map(([key, to]) => <Link key={to} to={to}>{t(key)}</Link>)}
        </div>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{shopName}</p><p>{t(language === "it" ? "home.italian" : "home.english")}</p><p>{zone}</p>
        </section>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
          {can("customers.read") && <>
            <Link to="/customers">{t("customers.quickSearchLabel")}</Link>
            <Link to="/customer-workspace">{t("home.openSelection")}</Link>
          </>}
          <button type="button" onClick={refresh} disabled={busy}>{t("home.refreshList")}</button>
        </section>
      </aside>
      <div className="crm-home-center">
        <h1 className="crm-home-band">{t("nav.home")} / {t("home.overview")}</h1>
        <div className="crm-home-content">
          <div className="crm-home-meta">
            <div><span>{t("home.workDate")}</span><strong><time dateTime={today}>{day(today)}</time></strong></div>
            <div>
              <label htmlFor={setPeriod ? "home-period" : undefined}>{t("home.period")}</label>
              {setPeriod ? <select id="home-period" value={preset} onChange={e => {
                if (e.target.value === "custom") { document.getElementById("report-from")?.focus(); return; }
                setPeriod({ from: e.target.value === "today" ? today : today.slice(0, 8) + "01", to: today });
              }}>
                <option value="today">{t("home.today")}</option>
                <option value="month">{t("home.month")}</option>
                <option value="custom">{t("home.custom")}</option>
              </select> : <strong>{t("home.today")}</strong>}
            </div>
            <div><span>{t("home.shop")}</span><strong>{shopName}</strong></div>
          </div>
          <div className="crm-home-metrics">
            {can("agenda.read") && <Link to="/agenda"><span className="crm-home-band">{t("home.appointments")}</span><strong>{agenda.error ? dash : agenda.data ? appointmentRows.filter(a => a.status === "scheduled" && wallTime(a.starts_at, zone).slice(0, 10) === today).length : dash}</strong></Link>}
            {can("orders.read") && can("operations.read") && <Link to="/operations?filter=incomplete_order"><span className="crm-home-band">{t("home.openOrders")}</span><strong>{ops.error ? dash : ops.data?.counts.incomplete_order ?? dash}</strong></Link>}
            {can("laboratory.read") && <Link to="/laboratory?status=ready"><span className="crm-home-band">{t("home.ready")}</span><strong>{jobs.error ? dash : jobs.data?.ready ?? dash}</strong></Link>}
            {can("accounting.read") && <Link to="/administration?tab=cash"><span className="crm-home-band">{t("home.receipts")}</span><strong>{receipts.error ? dash : todayReceipts}</strong>{receipts.error && <span role="alert">{t("home.loadFailed")}</span>}</Link>}
          </div>
          <div className="crm-home-pair">
            {can("agenda.read") && <HomeGrid title={t("home.todayAgenda")} headers={[t("home.time"), t("ops.customer"), t("home.reason"), t("common.status")]} state={agenda} rows={appointmentRows.slice(0, 6).map(a => ({
              key: a.id, cells: [wallTime(a.starts_at, zone).slice(11, 16), a.customer ? `${a.customer.first_name} ${a.customer.last_name}` : dash, <Link to={`/agenda?appointment_id=${a.id}`}>{a.title}</Link>, t(`status.${a.status}`)]
            }))} />}
            {can("laboratory.read") && <HomeGrid title={t("home.labQueue")} headers={[t("lab.job"), t("ops.customer"), t("common.status"), t("home.expected")]} state={jobs} rows={(jobs.data?.rows ?? []).map(job => ({
              key: job.id, highlight: job.status === "ready", cells: [<Link to={`/laboratory?job_id=${job.id}`}>{job.number}</Link>,
                job.customer ? `${job.customer.first_name} ${job.customer.last_name}` : dash, t(`lab.status.${job.status}`), job.expected_on ? day(job.expected_on) : dash],
            }))} />}
          </div>
          {can("operations.read") && <HomeGrid title={t("home.followupWork")} headers={[t("home.dueDate"), t("ops.customer"), t("home.activity"), t("common.status"), t("home.assignedTo")]} state={ops} rows={(ops.data?.activities.data ?? []).filter(a => a.source !== "appointment").slice(0, 6).map(a => ({
            key: `${a.source}-${a.id}`,
            cells: [day(a.due_on), a.customer ? `${a.customer.first_name} ${a.customer.last_name}` : dash, <Link to={a.url}>{a.title}</Link>, a.source === "reminder" ? t("ops.open") : dash, dash],
          }))} />}
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" disabled={busy} onClick={refresh}><RefreshCw />{t("common.refresh")}</button>
        {actionLinks.filter(([, , permission]) => can(permission)).map(([key, to, , Icon]) => <Link to={to} key={to}><Icon />{t(key)}</Link>)}
      </aside>
    </div>
    <div className="crm-home-detail">{children}</div>
  </div>;
}
