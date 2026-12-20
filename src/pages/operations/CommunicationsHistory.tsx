import { useState } from "react";
import { BookOpenText, MailPlus, Pencil, Search } from "lucide-react";
import { useTranslation } from "@/i18n";
import { HomeSidebar } from "@/pages/dashboard/eCommerce/HomeSidebar";
import type { CommunicationHistoryProps } from "../../../../contracts/operations/Communications";
import type { Message } from "../../../../contracts/operations/types";
import { formatMessageDate, selectedMessage } from "./communications-history-data";
import "./communications-history.css";

export default function CommunicationsHistory(props: CommunicationHistoryProps) {
  const { t, language } = useTranslation();
  const [selectedId, setSelectedId] = useState<number>();
  const rows = props.state.data?.data ?? [];
  const selected = selectedMessage(rows, selectedId);
  const dash = t("common.dash");
  const date = (value: string) => formatMessageDate(value, language, dash);
  const name = (message: Message) => [message.customer?.first_name, message.customer?.last_name].filter(Boolean).join(" ") || dash;
  const headers = ["ops.date", "ops.customer", "ops.channel", "ops.subject", "ops.status"];
  return <div className="crm-home crm-communications-history">
    <div className="crm-home-workbench">
      <HomeSidebar current="/communications" refresh={props.refresh} busy={props.state.busy} />
      <div className="crm-home-center">
        <h1 className="crm-home-band">{t("nav.home")} / {t("ops.communications")}</h1>
        <div className="crm-home-content">
          <div className="crm-communications-filters" role="group" aria-label={t("home.messageFilters")}>{props.filters}</div>
          {props.state.error && <p role="alert">{props.state.error}</p>}
          {props.state.busy && <p className="sr-only" role="status">{t("ops.loading")}</p>}
          <div className="crm-communications-table">
            <table aria-label={t("ops.history")}>
              <thead><tr>{headers.map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
              <tbody>
                {rows.map(message => <tr key={message.id} className={selected?.id === message.id ? "is-selected" : undefined}
                  onClick={() => setSelectedId(message.id)}>
                  <td>{date(message.scheduled_at)}</td><td>{name(message)}</td><td>{t("ops.email")}</td>
                  <td><button type="button" aria-pressed={selected?.id === message.id}
                    onClick={() => setSelectedId(message.id)} onDoubleClick={() => props.open(message)}>
                    {message.subject || dash}
                  </button></td>
                  <td>{props.statusLabel(message)}{message.error_message && <p>{message.error_message}</p>}</td>
                </tr>)}
                {!props.state.busy && !rows.length && <tr><td colSpan={headers.length}>{t("ops.noRecords")}</td></tr>}
                {Array.from({ length: Math.max(0, 8 - Math.max(rows.length, props.state.busy ? 0 : 1)) }, (_, index) =>
                  <tr key={index} aria-hidden="true">{headers.map(key => <td key={key}>&nbsp;</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <div className="crm-communications-pager">
            <span>{(props.state.data?.total ?? 0).toLocaleString(language)} · {props.page} / {props.state.data?.last_page ?? 1}</span>
            <button type="button" disabled={props.page <= 1} onClick={() => props.setPage(props.page - 1)}>{t("ops.previous")}</button>
            <button type="button" disabled={props.page >= (props.state.data?.last_page ?? 1)} onClick={() => props.setPage(props.page + 1)}>{t("ops.next")}</button>
          </div>
          <section className="crm-communications-selection">
            <h2 className="crm-home-band">{t("home.selectedMessage")}</h2>
            {selected && <>
              <dl><div><dt>{t("ops.customer")}</dt><dd>{name(selected)}</dd></div>
                <div><dt>{t("ops.subject")}</dt><dd>{selected.subject || dash}</dd></div>
                <div><dt>{t("ops.scheduled")}</dt><dd>{date(selected.scheduled_at)}</dd></div></dl>
              <div className="crm-communications-row-actions">{props.actionsFor(selected, false)}</div>
            </>}
          </section>
          {props.notices && <div className="crm-communications-notices">{props.notices}</div>}
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" disabled={props.state.busy} onClick={props.refresh}><Search />{t("home.searchMessages")}</button>
        {props.compose && <button type="button" onClick={props.compose}><MailPlus />{t("ops.compose")}</button>}
        <button type="button" onClick={props.templates}><BookOpenText />{t("ops.templates")}</button>
        <button type="button" disabled={!selected || props.state.busy} onClick={() => selected && props.open(selected)}><Pencil />{t("desktop.open")}</button>
      </aside>
    </div>
  </div>;
}
