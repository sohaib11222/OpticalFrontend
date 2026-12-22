import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useState, type ReactNode } from "react";
import { KeyRound, LockKeyhole, Pencil, RefreshCw, UserPlus } from "lucide-react";
import { useTranslation } from "@/i18n";
import { HomeSidebar } from "@/pages/dashboard/eCommerce/HomeSidebar";
import type { EmployeeHistoryProps, ActivityHistoryProps, WorkforceState } from "../../../../contracts/operations/Employees";
import "./home-workforce.css";

type Row = { id: number; cells: ReactNode[] };
function Desk({ path, title, refresh, busy, failed, filters, notices, actions, detail, detailTitle, headers, rows, selectedId, page, last, setPage }: {
  path: "/employees" | "/activity"; title: string; refresh: () => void; busy: boolean; failed: boolean; filters: ReactNode;
  notices?: ReactNode; actions: ReactNode; detail: ReactNode; detailTitle: string; headers: string[];
  rows: Row[]; selectedId?: number; page: number; last: number; setPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  return <div className={`crm-home crm-home-workforce crm-home-workforce--${path.slice(1)}`}>
    <div className="crm-home-workbench">
      <HomeSidebar current={path} refresh={refresh} busy={busy} />
      <div className="crm-home-center">
        <h1 className="crm-home-band">{t("nav.home")} / {title}</h1>
        <div className="crm-home-content">
          <div className="crm-workforce-filters">{filters}</div>{notices}
          <div className="crm-workforce-grid" aria-busy={busy}>
            <table aria-label={title}>
              <thead><tr>{headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>
                {rows.map(row => <tr className={selectedId === row.id ? "is-selected" : undefined} key={row.id}>
                  {row.cells.map((cell, i) => <td key={i}>{cell}</td>)}
                </tr>)}
                {!rows.length && !busy && !failed && <tr><td colSpan={headers.length}>{t("ops.noRecords")}</td></tr>}
                {busy && !rows.length && <CrmLoadingRows columns={headers.length} rows={7} />}
                {(!busy || rows.length > 0) && Array.from({ length: Math.max(0, 7 - Math.max(rows.length, busy || failed ? 0 : 1)) }, (_, i) =>
                  <tr key={`blank-${i}`} aria-hidden="true">{headers.map(h => <td key={h}>&nbsp;</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <div className="crm-workforce-pager">
            <span>{page} / {last}</span>
            <button type="button" disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>{t("ops.previous")}</button>
            <button type="button" disabled={busy || page >= last} onClick={() => setPage(page + 1)}>{t("ops.next")}</button>
          </div>
          <section className="crm-workforce-detail"><h2 className="crm-home-band">{detailTitle}</h2><div>{detail}</div></section>
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>{actions}
      </aside>
    </div>
  </div>;
}

function Feedback<T>({ state }: { state: WorkforceState<T> }) {
  const { t } = useTranslation();
  return <>{state.error && <p className="crm-workforce-notice" role="alert">{state.error}</p>}
    {state.busy && <CrmLoading label={t("ops.loading")} announcementOnly />}</>;
}

export function EmployeeHomeHistory({ state, page, setPage, filter, notices, canEdit, canReset, edit, invite, renew, resetPin, resetPassword }: EmployeeHistoryProps) {
  const { t } = useTranslation();
  const [selectedId, setSelected] = useState<number>();
  const employees = state.data?.data ?? [];
  const selected = employees.find(e => e.id === selectedId) ?? employees[0];
  const selectedCanEdit = !!selected && canEdit(selected);
  return <Desk path="/employees" title={t("ops.employees")} refresh={() => void state.reload()} busy={state.busy} failed={Boolean(state.error)}
    filters={filter} notices={<><p className="crm-workforce-notice">{t("ops.employeeHelp")}</p><Feedback state={state} />{notices}</>}
    headers={["ops.name", "ops.operator.username", "ops.role", "ops.status", "ops.operator.pinStatus"].map(k => t(k))}
    rows={employees.map(employee => ({
      id: employee.id,
      cells: [
        <button className="crm-workforce-select" type="button" aria-pressed={employee.id === selected?.id} onClick={() => setSelected(employee.id)}>{employee.name}</button>,
        employee.username ?? "—",
        employee.role === "owner" ? t("ops.operator.protectedOwner") : t("ops." + employee.role),
        t(employee.status === "suspended" ? "ops.operator.inactive" : employee.status === "invited" ? "ops.operator.pending" : "ops." + employee.status),
        t(employee.status !== "active" ? "ops.operator.pinUnavailable" : employee.pin_set ? "ops.operator.pinSet" : "ops.operator.pinNotSet"),
      ],
    }))}
    selectedId={selected?.id} page={page} last={state.data?.last_page ?? 1} setPage={setPage}
    actions={<>
      {invite && <button type="button" onClick={invite}><UserPlus aria-hidden="true" />{t("ops.operator.add")}</button>}
      {invite && edit && <button type="button" disabled={!selectedCanEdit || state.busy} onClick={() => selected && edit(selected)}><Pencil aria-hidden="true" />{t("ops.edit")}</button>}
      {invite && resetPassword && <button type="button" disabled={!selected || !canReset?.(selected, "password") || state.busy}
        onClick={() => selected && resetPassword(selected)}><KeyRound aria-hidden="true" />{t("ops.operator.resetPassword")}</button>}
      {invite && resetPin && <button type="button" disabled={!selected || !canReset?.(selected, "pin") || state.busy}
        onClick={() => selected && resetPin(selected)}><LockKeyhole aria-hidden="true" />{t("ops.operator.resetPin")}</button>}
      {invite && renew && <button type="button" disabled={!selectedCanEdit || state.busy || selected?.status !== "invited"} onClick={() => selected && renew(selected)}><RefreshCw aria-hidden="true" />{t("ops.renewInvitation")}</button>}
    </>}
    detailTitle={t("ops.operator.selected")}
    detail={selected && <>
      <strong>{selected.name}</strong>
      <p>{t("ops.role")}: {t("ops." + selected.role)} · {t("ops.status")}: {t(selected.status === "suspended" ? "ops.operator.inactive" : selected.status === "invited" ? "ops.operator.pending" : "ops." + selected.status)}</p>
      <p>{t("ops.operator.email")}: {selected.email}</p>
      {selected.role === "owner" && <p>{t("ops.operator.protectedOwner")}</p>}
      {selectedCanEdit && <p>{t("ops.permissionHelp")}</p>}
    </>}
  />;
}

export function ActivityHomeHistory({ state, page, setPage, filters, output, timezone }: ActivityHistoryProps) {
  const { t, language } = useTranslation();
  const rows = state.data?.data ?? [];
  const format = (value: string) => new Date(value).toLocaleString(language === "it" ? "it-IT" : "en-GB", { timeZone: timezone || undefined });
  const actionLabel = (action: string, target?: string | null) => {
    if (action === "operator.switched" && target) return t("ops.operator.auditSwitchedTo", { name: target });
    const key = "ops.operator.auditAction." + action;
    const label = t(key);
    return label !== key ? label : action;
  };
  return <Desk path="/activity" title={t("ops.audit")} refresh={() => void state.reload()} busy={state.busy} failed={Boolean(state.error)}
    filters={filters} notices={<Feedback state={state} />} actions={output}
    headers={["ops.date", "ops.actor", "ops.action", "ops.record"].map(k => t(k))}
    rows={rows.map(row => ({
      id: row.id,
      cells: [format(row.created_at), row.actor_name ?? row.actor?.name ?? String(row.actor_id ?? ""), actionLabel(row.action, row.target_operator_name),
        [row.subject_type, row.subject_id].filter(value => value != null).join(" #")],
    }))}
    page={page} last={state.data?.last_page ?? 1} setPage={setPage}
    detailTitle={language === "it" ? "Informazioni sul registro" : "Audit information"}
    detail={<><strong>{language === "it" ? "Il registro è di sola lettura." : "The activity log is read-only."}</strong>
      <p>{t("ops.operator.auditHelp")} {timezone && t("ops.operator.auditZone")}</p></>}
  />;
}
