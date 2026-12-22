import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useState, type ReactNode } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { HomeSidebar } from "@/pages/dashboard/eCommerce/HomeSidebar";
import { formatHomeDate } from "@/pages/dashboard/eCommerce/home-data";
import type { FollowupHistoryProps, ReminderCommands, ReminderHistoryProps } from "../../../../contracts/operations/Reminders";
import type { Followup, Reminder } from "../../../../contracts/operations/types";
import "./home-reminders.css";

type SheetRow = { id: number; cells: ReactNode[] };
type SheetAction = { caption: string; run?: () => void; icon: typeof Plus };

function Sheet({ current, title, help, filters, rows, columns, selectedId, choose, actions, summary, details, busy, error, refresh, pager, customerScoped }: {
  current: string; title: string; help: string; filters?: ReactNode; customerScoped?: boolean;
  rows: SheetRow[]; columns: string[]; selectedId?: number; choose: (id: number) => void;
  actions: SheetAction[]; summary: string; details?: ReactNode; busy: boolean; error: string; refresh: () => void;
  pager?: { page: number; last: number; setPage: (page: number) => void };
}) {
  const { t } = useTranslation();
  return <div className="crm-home crm-reminder-workbench">
    <div className="crm-home-workbench">
      {!customerScoped && <HomeSidebar current={current} refresh={refresh} busy={busy} />}
      <div className="crm-home-center">
        <h1 className="crm-home-band">{t(customerScoped ? "nav.customers" : "nav.home")} / {title}</h1>
        <div className="crm-home-content">
          {filters && <div className="crm-reminder-filters" role="group" aria-label={title}>{filters}</div>}
          <p className="crm-reminder-help">{help}</p>
          {error && <p role="alert" className="crm-reminder-error">{error}</p>}
          <div className="crm-loading-slot">{busy && <CrmLoading label={t("ops.loading")} />}</div>
          <div className="crm-reminder-table">
            <table aria-label={title} aria-busy={busy}>
              <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
              <tbody>
                {busy && !(rows.length) && <CrmLoadingRows columns={columns.length} rows={7} />}
                {rows.map(row => <tr key={row.id} onClick={() => choose(row.id)} className={row.id === selectedId ? "is-selected" : undefined}>
                  {row.cells.map((cell, index) => <td key={index}>{cell}</td>)}
                </tr>)}
                {!busy && !error && !rows.length && <tr><td colSpan={columns.length}>{t("ops.noRecords")}</td></tr>}
                {(!busy || rows.length > 0) && Array.from({ length: Math.max(0, 7 - Math.max(rows.length, busy ? 0 : 1)) }, (_, index) =>
                  <tr key={index} aria-hidden="true">{columns.map(column => <td key={column}>&nbsp;</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {pager && <div className="crm-reminder-pager">
            <span>{pager.page} / {pager.last}</span>
            <button type="button" disabled={pager.page === 1} onClick={() => pager.setPage(pager.page - 1)}>{t("ops.previous")}</button>
            <button type="button" disabled={pager.page >= pager.last} onClick={() => pager.setPage(pager.page + 1)}>{t("ops.next")}</button>
          </div>}
          <section className="crm-reminder-summary">
            <h2 className="crm-home-band">{summary}</h2>
            {details && <div>{details}</div>}
          </section>
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        {actions.map(({ caption, run, icon: Icon }) =>
          <button key={caption} type="button" disabled={!run || busy} onClick={run}><Icon aria-hidden="true" />{caption}</button>)}
      </aside>
    </div>
  </div>;
}

const chooseRow = <T extends { id: number }>(rows: T[], id?: number) => rows.find(row => row.id === id) ?? rows[0];

function SelectRow({ title, active, select }: { title: string; active: boolean; select: () => void }) {
  return <button type="button" className="crm-reminder-select" aria-pressed={active} onClick={select}>{title}</button>;
}

export function CustomerReminderLayout(props: ReminderHistoryProps) {
  return <HomeReminderLayout {...props} customerScoped />;
}

export function HomeReminderLayout(props: ReminderHistoryProps & { customerScoped?: boolean }) {
  const { t, language } = useTranslation();
  const isItalian = language === "it";
  const [selectedId, setSelectedId] = useState<number>();
  const rows = props.state.data?.data ?? [];
  const selected = chooseRow(rows, selectedId);
  const day = (value: string) => formatHomeDate(value, language);
  const selectedActions = selected ? props.commands(selected) : {};
  const commands = (actions: ReminderCommands): SheetAction[] => [
    { caption: t("ops.edit"), run: actions.edit, icon: Pencil },
    { caption: t("ops.complete"), run: actions.complete, icon: Check },
    { caption: t("ops.cancel"), run: actions.cancel, icon: X },
  ];
  const links = (row: Reminder) => <>
    {row.order_id && <Link to={"/orders/" + row.order_id}>{t("ops.order")} #{row.order_id}</Link>}
    {row.optical_record_id && row.customer_id && <Link to={"/customers/" + row.customer_id}>{t("ops.examination")} #{row.optical_record_id}</Link>}
  </>;
  return <Sheet
    current="/reminders" customerScoped={props.customerScoped} title={t("ops.reminders")} help={t("ops.reminderHelp")} filters={props.filters}
    busy={props.state.busy} error={props.state.error} refresh={props.refresh}
    selectedId={selected?.id} choose={setSelectedId}
    actions={props.create ? [{ caption: t("ops.addReminder"), run: props.create, icon: Plus }, ...commands(selectedActions)] : []}
    columns={[t("ops.deadline"), t("ops.type"), isItalian ? "Cliente / azioni" : "Customer / actions", t("ops.details"), isItalian ? "Stato / azioni" : "Status / actions"]}
    rows={rows.map(row => ({ id: row.id, cells: [
      day(row.due_on), t("ops." + row.kind),
      <>{row.customer && <p>{row.customer.first_name} {row.customer.last_name}</p>}{props.contact(row)}</>,
      <><SelectRow title={row.title} active={selected?.id === row.id} select={() => setSelectedId(row.id)} />
        {row.notes && <p>{row.notes}</p>}
        {row.automation_error && <p role="alert" className="crm-reminder-error">{t("ops.automationError")}</p>}
        <div className="crm-reminder-inline">{links(row)}</div></>,
      <><span>{t("ops." + row.status)}</span>
        {row.completion_note && <p>{row.completion_note}</p>}
        <div className="crm-reminder-inline">
          {commands(props.commands(row)).filter(action => action.run).map(action =>
            <button key={action.caption} type="button" onClick={action.run}>{action.caption}</button>)}
        </div></>,
    ] }))}
    pager={{ page: props.page, last: props.state.data?.last_page ?? 1, setPage: props.setPage }}
    summary={isItalian ? "Promemoria selezionato" : "Selected reminder"}
    details={selected && <>
      <strong>{selected.title}</strong>
      <div className="crm-reminder-inline">
        {selected.customer && <span>{t("ops.customer")}: {selected.customer.first_name} {selected.customer.last_name}</span>}
        <span>{t("ops.deadline")}: {day(selected.due_on)}</span>
        {links(selected)}
      </div>
      {selected.notes && <p>{t("ops.notes")}: {selected.notes}</p>}
      {selected.completion_note && <p>{selected.completion_note}</p>}
    </>}
  />;
}

export function HomeFollowupLayout(props: FollowupHistoryProps) {
  const { t, language } = useTranslation();
  const isItalian = language === "it";
  const [selectedId, setSelectedId] = useState<number>();
  const rows = props.state.data?.data ?? [];
  const selected = chooseRow(rows, selectedId);
  const active = (row: Followup) => t(row.active ? "ops.active" : "ops.disabled");
  const delay = (row: Followup) => `${row.offset} ${t("ops." + row.unit)}`;
  const category = props.categories.find(item => item.id === selected?.category_id);
  const template = props.templates.find(item => item.id === selected?.template_id);
  return <Sheet
    current="/followups" title={t("ops.followups")} help={t("ops.followupHelp")}
    busy={props.state.busy} error={props.state.error} refresh={props.refresh}
    selectedId={selected?.id} choose={setSelectedId}
    actions={props.create ? [
      { caption: t("ops.addRule"), run: props.create, icon: Plus },
      { caption: t("ops.edit"), run: selected && props.edit ? () => props.edit?.(selected) : undefined, icon: Pencil },
    ] : []}
    columns={[t("ops.name"), t("ops.trigger"), t("ops.delay"), t("ops.status"), t("ops.actions")]}
    rows={rows.map(row => ({ id: row.id, cells: [
      <SelectRow title={row.name} active={selected?.id === row.id} select={() => setSelectedId(row.id)} />,
      t("ops." + row.trigger), delay(row), active(row),
      props.edit && <button type="button" onClick={() => props.edit?.(row)}>{t("ops.edit")}</button>,
    ] }))}
    summary={isItalian ? "Regola selezionata" : "Selected rule"}
    details={selected && <>
      <strong>{selected.name}</strong>
      <div className="crm-reminder-inline">
        <span>{t("ops.startsOn")}: {formatHomeDate(selected.starts_on, language)}</span>
        <span>{t("ops." + selected.trigger)}</span><span>{delay(selected)}</span><span>{active(selected)}</span>
      </div>
      <div className="crm-reminder-inline">
        {category && <span>{t("ops.categoryFilter")}: {category.name}</span>}
        <span>{t("ops.leadDays")}: {selected.lead_days}</span>
        {template ? <span>{t("ops.automaticTemplate")}: {template.name}</span>
          : !selected.template_id && <span>{t("ops.noAutomaticMessage")}</span>}
      </div>
    </>}
  />;
}
