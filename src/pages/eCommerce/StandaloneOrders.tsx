import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useRef, useState } from "react";
import { FolderOpen, Plus, Printer, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import SourceLinks from "@/pages/integrations/SourceLinks";
import { amount, type Order } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import { orderStatus, ordersInVisibleDates, selectedOrder } from "./order-workbench-data";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./orders-workbench.css";

const states = ["draft", "confirmed", "fulfilled", "cancelled", "reversed"] as const;
type OrderBalance = { order_id: number; paid_minor: number; balance_minor: number; currency: string; price_decimals: number };

export default function StandaloneOrders() {
  const { t, language, formatDate, formatDateInput, translateError } = useTranslation();
  const local = (en: string, it: string) => language === "it" ? it : en;
  const { user } = useSession();
  const can = (permission: string) => Boolean(user?.permissions.includes(permission));
  const timezone = user?.shop?.timezone || "UTC";
  const canCreate = can("orders.write") && can("orders.create");
  const canPrint = can("orders.print");
  const paymentsAllowed = can("payments.read");
  const searchBox = useRef<HTMLInputElement>(null);
  const [params, setParams] = useSearchParams();
  const status = orderStatus(params.get("status"));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<number | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qp = new URLSearchParams({ search, page: String(page) });
  if (status !== "all") qp.set("status", status);
  const orders = useApiResource<Page<Order>>("/orders?" + qp);
  const invalidDates = Boolean(from && to && from > to);
  const dateFiltered = Boolean(from || to);
  const pageRows = orders.data?.data ?? [];
  const rows = invalidDates ? [] : ordersInVisibleDates(pageRows, from, to, value => formatDateInput(value, timezone));
  const selected = orders.error ? undefined : selectedOrder(rows, selection);
  const balances = useApiResource<Page<OrderBalance>>(
    paymentsAllowed && selected ? "/receivables?order_id=" + selected.id : null,
  );
  const balance = selected && !balances.error ? balances.data?.data.find(row => row.order_id === selected.id) : undefined;
  const orderUrl = selected ? "/orders/" + selected.id : null;
  const title = t("nav.orders");
  const dash = "—";

  function changeStatus(value: string) {
    const next = new URLSearchParams(params);
    if (value === "all") next.delete("status"); else next.set("status", value);
    setPage(1); setSelection(null); setParams(next, { replace: true });
  }
  function changePage(next: number) { setPage(next); setSelection(null); }
  function refresh() {
    orders.reload();
    if (paymentsAllowed && selected) balances.reload();
  }
  function balanceText(value: "paid_minor" | "balance_minor", order: Order) {
    return balance && order.id === balance.order_id
      ? amount(balance[value], balance.currency, balance.price_decimals) : dash;
  }
  const noResults = !orders.loading && !orders.error && rows.length === 0 && !invalidDates;

  return (
    <div className="crm-home crm-orders">
      <div className="crm-home-workbench">
        <aside className="crm-home-side">
          <h2 className="crm-home-band">{t("nav.sales")}</h2>
          <nav className="crm-home-side-links" aria-label={local("Sales sections", "Sezioni vendite")}>
            <Link to="/orders" aria-current={status !== "draft" ? "page" : undefined} onClick={() => changePage(1)}>{title}</Link>
            <Link to="/orders?status=draft" aria-current={status === "draft" ? "page" : undefined} onClick={() => changePage(1)}>{local("Quotations (drafts)", "Preventivi (bozze)")}</Link>
            {paymentsAllowed && <Link to="/payments">{t("ops.payments")}</Link>}
            {can("reports.read") && <Link to="/reports/sales">{t("nav.salesReport")}</Link>}
          </nav>
          <section className="crm-home-side-box">
            <h2 className="crm-home-band">{t("home.context")}</h2>
            <p>{user?.shop?.name ?? dash}</p>
            <p>{t(language === "it" ? "home.italian" : "home.english")}</p>
          </section>
          <section className="crm-home-side-box">
            <h2 className="crm-home-band">{t("home.quickActions")}</h2>
            <button type="button" onClick={() => searchBox.current?.focus()}>{t("common.search")}</button>
            {orderUrl ? <Link to={orderUrl}>{local("Open selected order", "Apri ordine selezionato")}</Link> :
              <button type="button" disabled>{local("Open selected order", "Apri ordine selezionato")}</button>}
            <button type="button" disabled={orders.loading} onClick={refresh}>{t("home.refreshList")}</button>
          </section>
        </aside>
        <section className="crm-home-center" aria-labelledby="sales-orders-title">
          <h1 className="crm-home-band" id="sales-orders-title"><span aria-hidden="true">{t("nav.sales")} / </span>{title}</h1>
          <div className="crm-home-content crm-order-workbench">
            <div className="crm-order-filters" aria-label={local("Order filters", "Filtri degli ordini")} role="group">
              <label><span>{t("orders.searchLabel")}</span><input ref={searchBox} value={search} maxLength={150}
                onChange={e => { setSearch(e.target.value); changePage(1); }}/></label>
              <label><span>{t("orders.statusFilter")}</span><select value={status} onChange={e => changeStatus(e.target.value)}>
                <option value="all">{t("orders.allStatuses")}</option>
                {states.map(state => <option key={state} value={state}>{t("status." + state)}</option>)}
              </select></label>
              <label><span>{t("ops.from")}</span><input type="date" value={from} onChange={e => { setFrom(e.target.value); setSelection(null); }} /></label>
              <label><span>{t("ops.to")}</span><input type="date" value={to} onChange={e => { setTo(e.target.value); setSelection(null); }} /></label>
            </div>
            {dateFiltered && !invalidDates && <p className="crm-order-key">{local("Dates filter the current page only.", "Le date filtrano solo la pagina corrente.")}</p>}
            {invalidDates && <p role="alert" className="crm-order-error">{local("The end date cannot be before the start date.", "La data finale non può precedere quella iniziale.")}</p>}
            {orders.error && <p role="alert" className="crm-order-error">{translateError(orders.error)}</p>}
            <div className="crm-loading-slot">{orders.loading && <CrmLoading label={t("orders.loading")} />}</div>
            <div className="crm-order-table" role="region" aria-label={t("orders.listTitle")} tabIndex={0}>
              <table aria-label={t("orders.listTitle")} aria-busy={orders.loading}>
                <thead><tr>
                  {[
                    t("orders.colOrder"), t("orders.colCustomer"), t("common.created"), t("common.status"), t("common.total"),
                    ...(paymentsAllowed ? [t("ops.paid"), t("ops.balance")] : []),
                  ].map(heading => <th key={heading} scope="col">{heading}</th>)}
                </tr></thead>
                <tbody>
              {orders.loading && !rows.length && <CrmLoadingRows columns={paymentsAllowed ? 7 : 5} rows={6} />}

                  {!orders.error && rows.map(order => {
                    const chosen = selected?.id === order.id;
                    return <tr key={order.id} className={chosen ? "is-selected" : ""}>
                      <td><button type="button" aria-pressed={chosen}
                        onClick={() => setSelection(order.id)}>{order.number}</button></td>
                      <td>{order.customer.first_name} {order.customer.last_name}</td>
                      <td>{formatDate(order.created_at, timezone)}</td>
                      <td data-order-status={order.status}>{t("status." + order.status)}</td>
                      <td className="crm-order-money">{amount(order.total_minor, order.currency, order.price_decimals)}</td>
                      {paymentsAllowed && <>
                        <td className="crm-order-money">{balanceText("paid_minor", order)}</td>
                        <td className="crm-order-money">{balanceText("balance_minor", order)}</td>
                      </>}
                    </tr>;
                  })}
                  {!orders.loading && !orders.error && !invalidDates && Array.from({ length: Math.max(0, 8 - rows.length) }, (_, i) =>
                    <tr aria-hidden="true" key={"empty-" + i}>{Array.from({ length: paymentsAllowed ? 7 : 5 }, (_, j) => <td key={j} />)}</tr>)}
                </tbody>
              </table>
            </div>
            {noResults && <p role="status">{t("orders.noneMatching")}</p>}
            <div className="crm-order-pager">
              <span>{t("common.recordsAndPage", { total: orders.data?.total ?? 0, page, last: orders.data?.last_page ?? 1 })}</span>
              <button type="button" disabled={orders.loading || page === 1} onClick={() => changePage(page - 1)}>{t("common.previous")}</button>
              <button type="button" disabled={orders.loading || page >= (orders.data?.last_page ?? 1)} onClick={() => changePage(page + 1)}>{t("common.next")}</button>
            </div>
            <section className="crm-order-selection" aria-labelledby="order-selection-title">
              <h2 className="crm-home-band" id="order-selection-title">{local("Selected order", "Ordine selezionato")}</h2>
              <dl className="crm-order-fields">
                <div><dt>{t("orders.colOrder")}</dt><dd>{orderUrl && selected ? <Link to={orderUrl}>{selected.number}</Link> : dash}</dd></div>
                <div><dt>{t("common.status")}</dt><dd>{selected ? t("status." + selected.status) : dash}</dd></div>
                <div><dt>{t("orders.colCustomer")}</dt><dd>{selected ? selected.customer.first_name + " " + selected.customer.last_name : dash}</dd></div>
                <div><dt>{paymentsAllowed ? t("ops.balance") : t("common.total")}</dt><dd>{selected
                  ? paymentsAllowed ? balanceText("balance_minor", selected) : amount(selected.total_minor, selected.currency, selected.price_decimals) : dash}</dd></div>
              </dl>
              {paymentsAllowed && selected && <div className="crm-order-key">
                {balances.loading ? <CrmLoading label={local("Loading the selected order balance…", "Caricamento del saldo dell’ordine selezionato…")} />
                  : balances.error ? <p className="crm-order-error" role="alert">{translateError(balances.error)}</p>
                  : <p>{balance ? local("Payment amounts shown for the selected order.", "Importi dei pagamenti mostrati per l’ordine selezionato.")
                    : local("No balance has been recorded for the selected order.", "Nessun saldo è stato registrato per l’ordine selezionato.")}</p>}
              </div>}
              <div className="crm-order-source"><SourceLinks kind="orders" /></div>
              <p className="crm-order-key">{t("orders.flow")}</p>
            </section>
          </div>
        </section>
        <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
          <h2 className="crm-home-band">{t("desktop.actions")}</h2>
          <button type="button" onClick={() => searchBox.current?.focus()}><Search aria-hidden="true"/>{t("common.search")}</button>
          {canCreate && <Link to="/orders/new"><Plus aria-hidden="true"/>{t("orders.newOrder")}</Link>}
          {orderUrl ? <Link to={orderUrl}><FolderOpen aria-hidden="true"/>{t("orders.viewOrder")}</Link>
            : <button type="button" disabled><FolderOpen aria-hidden="true"/>{t("orders.viewOrder")}</button>}
          {canPrint && (orderUrl ? <Link to={orderUrl + "/print"} aria-label={t("orders.printSheet")}><Printer aria-hidden="true"/>{local("Print", "Stampa")}</Link>
            : <button type="button" disabled aria-label={t("orders.printSheet")}><Printer aria-hidden="true"/>{local("Print", "Stampa")}</button>)}
          {can("orders.export") && <div className="crm-order-export"><OperationsWorkspace module="output-orders" compact /></div>}
        </aside>
      </div>
    </div>
  );
}
