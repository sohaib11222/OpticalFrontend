import { useState, type ReactNode } from "react";
import { Pencil, RefreshCw, UserPlus } from "lucide-react";
import { useTranslation } from "@/i18n";
import { HomeSidebar } from "@/pages/dashboard/eCommerce/HomeSidebar";
import type { EmployeeHistoryProps, ActivityHistoryProps, WorkforceState } from "../../../../contracts/operations/Employees";
import "./home-workforce.css";

type Row = { id: number; cells: ReactNode[] };
function Desk({ path, title, refresh, busy, filters, notices, actions, detail, detailTitle, headers, rows, selectedId, page, last, setPage }: {
  path: "/employees" | "/activity"; title: string; refresh: () => void; busy: boolean; filters: ReactNode;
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
          <div className="crm-workforce-grid">
            <table aria-label={title}>
              <thead><tr>{headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>
                {rows.map(row => <tr className={selectedId === row.id ? "is-selected" : undefined} key={row.id}>
                  {row.cells.map((cell, i) => <td key={i}>{cell}</td>)}
                </tr>)}
                {!rows.length && !busy && <tr><td colSpan={headers.length}>{t("ops.noRecords")}</td></tr>}
                {Array.from({ length: Math.max(0, 7 - Math.max(rows.length, busy ? 0 : 1)) }, (_, i) =>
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
    {state.busy && <p className="sr-only" role="status">{t("ops.loading")}</p>}</>;
}

export function EmployeeHomeHistory({ state, page, setPage, filter, notices, canEdit, edit, invite, renew }: EmployeeHistoryProps) {
  const { t, language } = useTranslation();
  const [selectedId, setSelected] = useState<number>();
  const employees = state.data?.data ?? [];
  const selected = employees.find(e => e.id === selectedId) ?? employees[0];
  const selectedCanEdit = !!selected && canEdit(selected);
  return <Desk path="/employees" title={t("ops.employees")} refresh={() => void state.reload()} busy={state.busy}
    filters={filter} notices={<><p className="crm-workforce-notice">{t("ops.employeeHelp")}</p><Feedback state={state} />{notices}</>}
    headers={["ops.name", "ops.email", "ops.role", "ops.status", "ops.actions"].map(k => t(k))}
    rows={employees.map(employee => ({
      id: employee.id,
      cells: [
        <button className="crm-workforce-select" type="button" aria-pressed={employee.id === selected?.id} onClick={() => setSelected(employee.id)}>{employee.name}</button>,
        employee.email, t("ops." + employee.role), t("ops." + employee.status),
        canEdit(employee) ? <div className="crm-workforce-row-actions">
          {edit && <button type="button" onClick={() => edit(employee)}>{t("ops.edit")}</button>}
          {renew && employee.status === "invited" && <button type="button" onClick={() => renew(employee)}>{t("ops.renewInvitation")}</button>}
        </div> : employee.role === "owner" ? (language === "it" ? "Protetto" : "Protected") : null,
      ],
    }))}
    selectedId={selected?.id} page={page} last={state.data?.last_page ?? 1} setPage={setPage}
    actions={<>
      {invite && <button type="button" onClick={invite}><UserPlus aria-hidden="true" />{t("ops.inviteEmployee")}</button>}
      {invite && edit && <button type="button" disabled={!selectedCanEdit || state.busy} onClick={() => selected && edit(selected)}><Pencil aria-hidden="true" />{t("ops.edit")}</button>}
      {invite && renew && <button type="button" disabled={!selectedCanEdit || state.busy || selected?.status !== "invited"} onClick={() => selected && renew(selected)}><RefreshCw aria-hidden="true" />{t("ops.renewInvitation")}</button>}
    </>}
    detailTitle={language === "it" ? "Dipendente selezionato" : "Selected employee"}
    detail={selected && <>
      <strong>{selected.name}</strong>
      <p>{t("ops.role")}: {t("ops." + selected.role)} · {t("ops.status")}: {t("ops." + selected.status)}</p>
      {selectedCanEdit && <p>{t("ops.permissionHelp")}</p>}
    </>}
  />;
}

export function ActivityHomeHistory({ state, page, setPage, filters, output }: ActivityHistoryProps) {
  const { t, language } = useTranslation();
  const rows = state.data?.data ?? [];
  const format = (value: string) => new Date(value).toLocaleString(language === "it" ? "it-IT" : "en-GB");
  return <Desk path="/activity" title={t("ops.audit")} refresh={() => void state.reload()} busy={state.busy}
    filters={filters} notices={<Feedback state={state} />} actions={output}
    headers={["ops.date", "ops.actor", "ops.action", "ops.record"].map(k => t(k))}
    rows={rows.map(row => ({
      id: row.id,
      cells: [format(row.created_at), row.actor?.name ?? String(row.actor_id ?? ""), row.action,
        [row.subject_type, row.subject_id].filter(value => value != null).join(" #")],
    }))}
    page={page} last={state.data?.last_page ?? 1} setPage={setPage}
    detailTitle={language === "it" ? "Informazioni sul registro" : "Audit information"}
    detail={<><strong>{language === "it" ? "Il registro è di sola lettura." : "The activity log is read-only."}</strong>
      <p>{language === "it" ? "Filtra per azione, ID utente o data. L’esportazione richiede il relativo permesso." : "Filter by action, user ID, or dates. Export is available only to authorized users."}</p></>}
  />;
}
