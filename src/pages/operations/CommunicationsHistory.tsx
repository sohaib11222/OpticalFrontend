import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useState } from "react";
import { ArrowLeft, BookOpenText, MailPlus, Pencil, Plus, RefreshCw, Search } from "lucide-react";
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
  if (props.templateShelf) return <TemplatesWorkspace shelf={props.templateShelf} props={props} />;
  return <div className={`crm-home crm-communications-history${props.customerScoped ? " crm-communications-scoped" : ""}`}>
    <div className="crm-home-workbench">
      {!props.customerScoped && <HomeSidebar current="/communications" refresh={props.refresh} busy={props.state.busy} />}
      <div className="crm-home-center">
        <h1 className="crm-home-band">{props.customerScoped ? "" : <>{t("nav.home")} / </>}{t("ops.communications")}</h1>
        <div className="crm-home-content">
          <div className="crm-communications-filters" role="group" aria-label={t("home.messageFilters")}>{props.filters}</div>
          {props.state.error && <p role="alert">{props.state.error}</p>}
          <div className="crm-loading-slot">{props.state.busy && <CrmLoading label={t("ops.loading")} />}</div>
          <div className="crm-communications-table">
            <table aria-label={t("ops.history")} aria-busy={props.state.busy}>
              <thead><tr>{headers.map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
              <tbody>
                {props.state.busy && !(rows.length) && <CrmLoadingRows columns={headers.length} rows={8} />}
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
                {(!props.state.busy || rows.length > 0) && Array.from({ length: Math.max(0, 8 - Math.max(rows.length, props.state.busy ? 0 : 1)) }, (_, index) =>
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

function TemplatesWorkspace({ shelf, props }: {
  shelf: NonNullable<CommunicationHistoryProps["templateShelf"]>;
  props: CommunicationHistoryProps;
}) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<number>();
  const rows = (shelf.state.data?.data ?? []).filter(row => row.channel === "email");
  const selected = rows.find(row => row.id === selectedId) ?? rows[0];
  const dash = t("common.dash");
  return <div className={`crm-home crm-communications-templates${props.customerScoped ? " crm-communications-scoped" : ""}`}>
    <div className="crm-home-workbench">
      {!props.customerScoped && <HomeSidebar current="/communications" refresh={shelf.refresh} busy={shelf.state.busy} />}
      <div className="crm-home-center">
        <h1 className="crm-home-band">{props.customerScoped ? "" : <>{t("nav.home")} / </>}{t("ops.communications")} / {t("ops.templates")}</h1>
        <div className="crm-home-content" aria-busy={shelf.state.busy}>
          {shelf.state.error && <p role="alert">{shelf.state.error}</p>}
          {shelf.state.busy && <CrmLoading label={t("ops.loading")} />}
          <div className="crm-communications-table crm-template-list">
            <table aria-label={t("ops.templates")}>
              <thead><tr>{["ops.name","ops.channel","ops.purpose","ops.subject","ops.status"].map(key =>
                <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
              <tbody>
                {rows.map(row => <tr key={row.id} className={selected?.id === row.id ? "is-selected" : undefined}
                  onClick={() => setSelectedId(row.id)}>
                  <td><button type="button" aria-pressed={selected?.id === row.id}
                    onClick={() => setSelectedId(row.id)} onDoubleClick={() => shelf.edit?.(row)}>{row.name}</button></td>
                  <td>{t("ops.email")}</td><td>{t("ops." + row.purpose)}</td><td>{row.subject || dash}</td>
                  <td>{t(row.active ? "ops.active" : "ops.disabled")}</td>
                </tr>)}
                {!shelf.state.busy && !rows.length && !shelf.state.error && <tr><td colSpan={5}>{t("ops.noRecords")}</td></tr>}
              </tbody>
            </table>
          </div>
          <section className="crm-communications-selection">
            <h2 className="crm-home-band">{t("ops.template")}</h2>
            {selected && <>
              <dl>
                <div><dt>{t("ops.name")}</dt><dd>{selected.name}</dd></div>
                <div><dt>{t("ops.subject")}</dt><dd>{selected.subject || dash}</dd></div>
                <div><dt>{t("ops.status")}</dt><dd>{t(selected.active ? "ops.active" : "ops.disabled")}</dd></div>
                <div className="crm-template-preview"><dt>{t("ops.message")}</dt><dd>{selected.body}</dd></div>
              </dl>
            </>}
          </section>
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" onClick={shelf.back}><ArrowLeft />{t("ops.history")}</button>
        <button type="button" disabled={shelf.state.busy} onClick={shelf.refresh}><RefreshCw />{t(shelf.state.error ? "ops.retry" : "home.refreshList")}</button>
        {props.compose && <button type="button" onClick={props.compose}><MailPlus />{t("ops.compose")}</button>}
        {shelf.add && <button type="button" onClick={shelf.add}><Plus />{t("ops.addTemplate")}</button>}
        {shelf.edit && <button type="button" disabled={!selected || shelf.state.busy} onClick={() => selected && shelf.edit?.(selected)}><Pencil />{t("ops.edit")}</button>}
      </aside>
    </div>
  </div>;
}
