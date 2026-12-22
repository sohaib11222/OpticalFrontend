import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { CheckCircle2, Pencil, Printer, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatHomeDate } from "@/pages/dashboard/eCommerce/home-data";
import "@/pages/dashboard/eCommerce/home-overview.css";
import type { LaboratoryJob } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import { canAdvanceLaboratory, filterLaboratoryPage, laboratoryJobId, laboratoryNextAction,
  laboratoryStatus, laboratoryStatuses, type LaboratoryAction } from "./laboratory-queue";
import "./laboratory-workbench.css";

export type LaboratoryDetailsProps = {
  id: number;
  close: () => void;
  changed: () => void;
  transition: (job: LaboratoryJob, action: LaboratoryAction | "cancel") => Promise<void>;
  transitionBusy: boolean;
  transitionError?: string;
  refreshToken: number;
};

export default function LaboratoryWorkbench({ Details, Catalogue }: {
  Details: ComponentType<LaboratoryDetailsProps>;
  Catalogue: ComponentType;
}) {
  const { user } = useSession();
  const { t, language, translateError } = useTranslation();
  const it = language === "it";
  const can = (permission: string) => !!user?.permissions.includes(permission);
  const [params, setParams] = useSearchParams();
  const status = laboratoryStatus(params.get("status"));
  const openId = laboratoryJobId(params.get("job_id"));
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState({ value: "", label: "" });
  const [date, setDate] = useState("");
  const [selectedId, setSelectedId] = useState<number>();
  const [transitionBusy, setTransitionBusy] = useState(false);
  const [cancellation, setCancellation] = useState<{ open: boolean; job: LaboratoryJob; reason: string } | null>(null);
  const dismissCancellation = () => setCancellation(current => current ? { ...current, open: false } : null);
  const cancellationOrigin = useRef<Element | null>(null);
  const [transitionError, setTransitionError] = useState<{ id: number; message: string }>();
  const [refreshToken, setRefreshToken] = useState(0);
  const searchField = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const jobs = useApiResource<Page<LaboratoryJob>>(can("laboratory.read") ?
    "/laboratory-jobs?" + new URLSearchParams({ ...(status ? { status } : {}), page: String(page) }) : null);
  const fetched = jobs.data?.data ?? [];
  const rows = filterLaboratoryPage(fetched, { search, supplier: supplier.value, date });
  const preview = rows.find(row => row.id === selectedId)
    ?? (openId ? rows.find(row => row.id === openId) : rows[0]);
  const nextAction = preview && laboratoryNextAction[preview.status];
  const hasLocalFilters = !!(search.trim() || supplier.value || date);
  const laboratories = new Map(fetched.map(job => [
    job.laboratory_supplier_id == null ? "unassigned" : String(job.laboratory_supplier_id),
    job.laboratory?.name ?? t("lab.unassigned"),
  ]));
  if (supplier.value && !laboratories.has(supplier.value)) laboratories.set(supplier.value, supplier.label);
  const title = t("lab.title");
  const queue = it ? "Lavorazioni" : "Job queue";
  const dash = t("common.dash");
  const text = (key: "status" | "ordered" | "quality_control") =>
    key === "status" ? t("lab.status") : t("lab.status." + key);
  const displayDate = (value: string | null) => value ? formatHomeDate(value, language) : dash;
  const changeStatus = (value: string) => {
    setPage(1);
    setSelectedId(undefined);
    setParams(existing => {
      const next = new URLSearchParams(existing);
      if (value) next.set("status", value); else next.delete("status");
      return next;
    }, { replace: true });
  };
  const open = (row: LaboratoryJob) => {
    setSelectedId(row.id);
    if (openId === row.id) {
      editor.current?.scrollIntoView({ block: "start" });
      return;
    }
    setParams(existing => {
      const next = new URLSearchParams(existing);
      next.set("job_id", String(row.id));
      return next;
    }, { replace: true });
  };
  const close = () => {
    setParams(existing => {
      const next = new URLSearchParams(existing);
      next.delete("job_id");
      return next;
    }, { replace: true });
    searchField.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (openId) editor.current?.scrollIntoView({ block: "start" });
  }, [openId]);
  const refresh = () => { jobs.reload(); setRefreshToken(value => value + 1); };
  const strictActions = user?.role?.startsWith("operator_") === true;
  const labCan = (permission: string) => permission !== "laboratory.write"
    ? can(permission) : can(permission) && (!strictActions || can("laboratory.edit"));
  const canCancel = can("laboratory.write") && (!strictActions || can("laboratory.archive"));
  const commitTransition = async (job: LaboratoryJob, action: LaboratoryAction | "cancel", reason?: string) => {
    if (transitionBusy || (action === "cancel" ? !canCancel || !reason || reason.trim().length < 3 : !canAdvanceLaboratory(action, labCan))) return;
    setTransitionBusy(true);
    setTransitionError(undefined);
    try {
      await api.post("/laboratory-jobs/" + job.id + "/" + action, {
        version: job.version, creation_key: crypto.randomUUID(), ...(reason ? { reason } : {}),
      });
      if (action === "cancel") dismissCancellation();
      refresh();
    } catch (problem) {
      setTransitionError({ id: job.id, message: problem instanceof Error ? translateError(problem.message) : t("lab.updateFailed") });
    } finally { setTransitionBusy(false); }
  };
  const transition = async (job: LaboratoryJob, action: LaboratoryAction | "cancel") => {
    if (action !== "cancel") return commitTransition(job, action);
    if (!transitionBusy && canCancel) {
      setTransitionError(undefined);
      cancellationOrigin.current = document.activeElement;
      setCancellation({ open: true, job, reason: "" });
    }
  };
  const headers = [t("lab.job"), t("lab.order"), t("lab.customer"), t("lab.laboratory"), t("lab.expectedDelivery"), t("lab.status")];
  if (!can("laboratory.read")) return <p role="alert">{t("lab.noAccess")}</p>;
  return <div className="crm-home crm-laboratory">
    <div className="crm-home-workbench">
      <aside className="crm-home-side" aria-label={title}>
        <h2 className="crm-home-band">{title}</h2>
        <nav className="crm-home-side-links" aria-label={it ? "Sezioni laboratorio" : "Laboratory sections"}>
          {([["", queue], ["ordered", text("ordered")], ["quality_control", text("quality_control")]] as const).map(([value, label]) =>
            <button key={value} className="crm-laboratory-section-link" type="button"
              aria-current={status === value || (value === "" && status !== "ordered" && status !== "quality_control") ? "page" : undefined}
              onClick={() => changeStatus(value)}>{label}</button>)}
          {can("shop.update") && <a href="#service-catalogue">{it ? "Servizi ottici" : "Optical services"}</a>}
        </nav>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? dash}</p><p>{t(it ? "home.italian" : "home.english")}</p><p>{user?.shop?.timezone ?? "UTC"}</p>
        </section>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
          <button type="button" onClick={() => searchField.current?.focus()}>{t("common.search")}</button>
          <button type="button" onClick={() => preview && open(preview)} disabled={!preview}>{t("home.openSelection")}</button>
          <button type="button" onClick={refresh} disabled={jobs.loading}>{t("home.refreshList")}</button>
        </section>
      </aside>
      <div className="crm-home-center">
        <h1 className="crm-home-band">{title} / {queue}</h1>
        <div className="crm-home-content">
          <div className="crm-laboratory-filters" role="group" aria-label={it ? "Filtri laboratorio" : "Laboratory filters"}>
            <div><label htmlFor="lab-search">{it ? "Ordine / cliente" : "Order / customer"}</label>
              <input id="lab-search" type="search" ref={searchField} value={search} onChange={event => setSearch(event.target.value)} /></div>
            <div><label htmlFor="job-status">{text("status")}</label>
              <select id="job-status" value={status} onChange={event => changeStatus(event.target.value)}><option value="">{t("lab.all")}</option>
                {laboratoryStatuses.map(value => <option key={value} value={value}>{t("lab.status." + value)}</option>)}</select></div>
            <div><label htmlFor="lab-supplier-filter">{t("lab.laboratory")}</label>
              <select id="lab-supplier-filter" value={supplier.value} onChange={event => setSupplier({
                value: event.target.value, label: event.target.selectedOptions[0]?.textContent ?? "",
              })}><option value="">{t("common.all")}</option>
                {[...laboratories].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div><label htmlFor="lab-date-filter">{t("lab.expectedDelivery")}</label>
              <input id="lab-date-filter" type="date" value={date} onChange={event => setDate(event.target.value)} /></div>
          </div>
          {jobs.error && <p role="alert" className="text-destructive">{t("lab.loadFailed")}</p>}
          {transitionError && openId !== transitionError.id && <p role="alert" className="text-destructive">{transitionError.message}</p>}
          <div className="crm-loading-slot">{jobs.loading && <CrmLoading label={t("lab.loading")} />}</div>
          <div className="crm-laboratory-table" aria-busy={jobs.loading}>
            <table aria-label={queue}>
              <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
              <tbody>
                {jobs.loading && !(rows.length) && <CrmLoadingRows columns={headers.length} rows={8} />}
                {rows.map(job => <tr key={job.id} className={preview?.id === job.id ? "is-selected" : undefined} onClick={() => setSelectedId(job.id)}>
                  <td><button type="button" aria-pressed={preview?.id === job.id} onClick={() => setSelectedId(job.id)}
                    onDoubleClick={() => open(job)}>{job.number}</button></td>
                  <td>{job.order ? <Link to={"/orders/" + job.order.id}>{job.order.number}</Link> : dash}</td>
                  <td>{job.customer ? job.customer.first_name + " " + job.customer.last_name : dash}</td>
                  <td>{job.laboratory?.name ?? t("lab.unassigned")}</td>
                  <td>{displayDate(job.expected_on)}</td><td data-lab-state={job.status}>{t("lab.status." + job.status)}</td>
                </tr>)}
                {!jobs.loading && !jobs.error && !rows.length && <tr><td colSpan={headers.length}>{t("lab.none")}</td></tr>}
                {(!jobs.loading || rows.length > 0) && Array.from({ length: Math.max(0, 8 - Math.max(rows.length, jobs.loading ? 0 : 1)) }, (_, index) =>
                  <tr key={index} aria-hidden="true">{headers.map(header => <td key={header}>&nbsp;</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <div className="crm-laboratory-pager">
            <span>{hasLocalFilters
              ? (it ? `${rows.length} risultati in questa pagina` : `${rows.length} matches on this page`)
              : (it ? `${jobs.data?.total ?? 0} lavori` : `${jobs.data?.total ?? 0} jobs`)} · {page} / {jobs.data?.last_page ?? 1}</span>
            <button type="button" disabled={jobs.loading || page <= 1} onClick={() => { setSelectedId(undefined); setPage(page - 1); }}>{t("common.previous")}</button>
            <button type="button" disabled={jobs.loading || page >= (jobs.data?.last_page ?? 1)} onClick={() => { setSelectedId(undefined); setPage(page + 1); }}>{t("common.next")}</button>
          </div>
          <section className="crm-laboratory-summary">
            <h2 className="crm-home-band">{it ? "Lavorazione selezionata" : "Selected job"}</h2>
            {preview && <dl>
              <div><dt>{t("lab.job")}</dt><dd>{preview.number}</dd></div>
              <div><dt>{it ? "Ordine collegato" : "Linked order"}</dt><dd>{preview.order
                ? <Link to={"/orders/" + preview.order.id}>{preview.order.number}</Link> : dash}</dd></div>
              <div><dt>{t("lab.status")}</dt><dd>{t("lab.status." + preview.status)}</dd></div>
              <div><dt>{t("lab.expectedDelivery")}</dt><dd>{displayDate(preview.expected_on)}</dd></div>
            </dl>}
            {openId && <div className="crm-laboratory-envelope crm-laboratory-detail" ref={editor}>
              <Details key={openId} id={openId} close={close} changed={jobs.reload}
                transition={transition} transitionBusy={transitionBusy} transitionError={transitionError?.id === openId ? transitionError.message : undefined} refreshToken={refreshToken} />
            </div>}
          </section>
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" onClick={() => searchField.current?.focus()}><Search aria-hidden="true" />{t("common.search")}</button>
        <button type="button" disabled={!preview || jobs.loading} onClick={() => preview && open(preview)}><Pencil aria-hidden="true" />{t("lab.open")}</button>
        <button type="button" disabled={!nextAction || jobs.loading || transitionBusy || !canAdvanceLaboratory(nextAction, labCan)}
          title={nextAction ? t("lab.action." + nextAction) : undefined}
          onClick={() => preview && nextAction && void transition(preview, nextAction)}>
          <CheckCircle2 aria-hidden="true" />{nextAction === "deliver" ? t("lab.action.deliver") : it ? "Avanza" : "Advance"}
        </button>
        {can("orders.print") && (preview?.order ? <Link to={"/orders/" + preview.order.id + "/print"}><Printer aria-hidden="true" />{it ? "Stampa ordine" : "Print order"}</Link>
          : <button type="button" disabled><Printer aria-hidden="true" />{it ? "Stampa ordine" : "Print order"}</button>)}
      </aside>
    </div>
    {can("shop.update") && <div className="crm-laboratory-catalogue" id="service-catalogue"><Catalogue /></div>}
    {cancellation && <Dialog open={cancellation.open} onOpenChange={open => { if (!open && !transitionBusy) dismissCancellation(); }}>
      <DialogContent onCloseAutoFocus={event => {
        if (cancellationOrigin.current instanceof HTMLElement && cancellationOrigin.current.isConnected) {
          event.preventDefault();
          cancellationOrigin.current.focus();
        }
      }}>
        <DialogHeader><DialogTitle>{t("lab.cancelJob")}</DialogTitle><DialogDescription>{cancellation.job.number}</DialogDescription></DialogHeader>
        <form className="grid gap-3" onSubmit={event => {
          event.preventDefault();
          if (cancellation.open) void commitTransition(cancellation.job, "cancel", cancellation.reason);
        }}>
          <div><Label htmlFor="lab-cancellation-reason">{t("lab.cancelReason")}</Label>
            <Input id="lab-cancellation-reason" value={cancellation.reason} required minLength={3} maxLength={2000} disabled={transitionBusy}
              onChange={event => setCancellation({ ...cancellation, reason: event.target.value })} />
          </div>
          {transitionError?.id === cancellation.job.id && <p role="alert" className="text-destructive">{transitionError.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={transitionBusy} onClick={dismissCancellation}>{t("common.cancel")}</Button>
            <Button type="submit" variant="destructive" disabled={transitionBusy || cancellation.reason.trim().length < 3}>{t("lab.cancelJob")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>}
  </div>;
}
