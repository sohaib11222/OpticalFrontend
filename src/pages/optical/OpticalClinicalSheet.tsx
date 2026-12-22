import { CrmLoading } from "@/components/ui/crm-loading";
import { useState } from "react";
import type { RegisterDraftSave } from "@/lib/customer-draft-save";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ClipboardPlus, Pencil, Printer } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../../contracts/session";
import type { Customer, Page } from "../../../../contracts/customers";
import type { OpticalDefinition, OpticalRecord } from "../../../../contracts/optical";
import OpticalForm from "./OpticalForm";
import "./optical-clinical-sheet.css";

type Kind = Extract<OpticalDefinition["kind"], "optometry" | "contact_lens" | "examination">;

export function OpticalClinicalSheet({
  customer, kind, onChange, actionMount, onEditingChange, onLensDocuments, registerSaveAndLeave,
}: {
  customer: Customer;
  kind: Kind;
  onChange: () => void;
  actionMount?: HTMLElement | null;
  onEditingChange?: (editing: boolean) => void;
  registerSaveAndLeave?: RegisterDraftSave;
  onLensDocuments?: () => void;
}) {
  const { user } = useSession();
  const { t, translateError, formatDate, language } = useTranslation();
  const [page, setPage] = useState(1);
  const [lensTab, setLensTab] = useState(0);
  const [selected, setSelected] = useState<OpticalRecord | null>(null);
  const [editing, setEditing] = useState<OpticalRecord | "new" | null>(null);
  const [related, setRelated] = useState<OpticalRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [amendKey, setAmendKey] = useState(() => crypto.randomUUID());
  const path = "/customers/" + customer.id + "/optical";
  const definitions = useApiResource<{data: OpticalDefinition[]}>("/optical/dictionary");
  const records = useApiResource<Page<OpticalRecord>>(path + "?" + new URLSearchParams({ kind, page: String(page) }));
  const record = selected ?? records.data?.data[0] ?? null;
  const shown = related ?? record;
  const definition = definitions.data?.data.find((d) => d.kind === (related?.kind ?? kind));
  const active = customer.status === "active";
  const permitted = (value: string) => !!user?.permissions.includes(value);
  const canWrite = active && permitted("optical.write");
  const title = t("optical.kind." + (related?.kind ?? kind));
  const setEditor = (value: OpticalRecord | "new" | null) => {
    setError("");
    setEditing(value);
    onEditingChange?.(!!value);
  };
  const refresh = () => {
    records.reload();
    onChange();
  };
  const errorText = (cause: unknown) =>
    cause instanceof ApiError
      ? translateError([cause.message, ...Object.values(cause.errors).flat()].join(" "))
      : cause instanceof Error ? translateError(cause.message) : t("optical.error.operationFailed");

  const open = async (id: number, asRelated = false) => {
    if (editing || busy) return;
    setBusy(true);
    setError("");
    setReason("");
    try {
      const r = await api.request<{data: OpticalRecord}>(path + "/" + id);
      if (asRelated || r.data.kind !== kind) setRelated(r.data);
      else {
        setRelated(null);
        setSelected(r.data);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const stage = async (action: "finalize" | "amend") => {
    if (!record || editing || busy || related) return;
    setBusy(true);
    setError("");
    try {
      const r = await api.post<{data: OpticalRecord}>(path + "/" + record.id + "/" + action, {
        version: record.version,
        ...(action === "amend" ? { reason: reason.trim(), creation_key: amendKey } : {}),
      });
      setSelected(r.data);
      setReason("");
      if (action === "amend") {
        setPage(1);
        setAmendKey(crypto.randomUUID());
        setEditor(r.data);
      }
      refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const exportLens = async () => {
    if (!shown || shown.kind !== "contact_lens" || !permitted("optical.export") || busy) return;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ purpose:"export", format:"json", customer_id:String(customer.id), record_id:String(shown.id) });
      const result = await api.request<{filename:string;record:OpticalRecord}>("/record-output/optical?" + query);
      const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(result.record,null,2)],{type:"application/json"}));
      const link = document.createElement("a");
      link.href=objectUrl;
      link.download=result.filename;
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const commands = !editing && <>
    {!related && canWrite && <button className="crm-sheet-command" disabled={busy || !definition} type="button" onClick={() => setEditor("new")}><ClipboardPlus aria-hidden="true" />{t("optical.sheetUi.new")}</button>}
    {!related && canWrite && permitted("optical.edit") && record?.status === "draft" && <button className="crm-sheet-command" disabled={busy} type="button" onClick={() => setEditor(record)}><Pencil aria-hidden="true" />{t("optical.care.editDraft")}</button>}
    {shown?.kind === "contact_lens" && permitted("optical.export") && <button className="crm-sheet-command" type="button" disabled={busy} onClick={() => void exportLens()}>{language === "it" ? "Esporta JSON" : "Export JSON"}</button>}
    {shown && permitted("optical.print") && <Link className="crm-sheet-command" to={path + "/" + shown.id + "/print"} target="_blank" rel="noopener"><Printer aria-hidden="true" />{t("optical.care.printSheet")}</Link>}
  </>;
  const movePage = (offset: number) => {
    setError("");
    setReason("");
    setRelated(null);
    setSelected(null);
    setPage((p) => p + offset);
  };
  const currentKey = shown?.id ?? 0;
  const relatedKind = related && related.kind !== kind;
  const showMetadata = !!shown && (!editing || editing !== "new");

  return <section className="crm-clinical-sheet" aria-label={title} data-clinical-kind={kind}>
    <div className="crm-sheet-toolbar">
      {actionMount ? createPortal(commands, actionMount) : <div className="crm-sheet-tools">{commands}</div>}
      {related && <button className="crm-sheet-command" type="button" onClick={() => { setError(""); setRelated(null); }}>{t("optical.sheetUi.back")}</button>}
      {showMetadata && <span className="crm-sheet-status">{t("status." + shown.status)} · {t("optical.care.recordRef", { id: shown.id, revision: shown.revision })}</span>}
    </div>
    {(definitions.error || records.error || error) && <p className="crm-sheet-error" role="alert">{error || translateError(definitions.error || records.error)}</p>}
    {(definitions.loading || records.loading && !shown || busy && !shown) && <CrmLoading label={t("optical.care.loadingRecords")} />}
    {definition && (!records.loading || shown || editing) && (
      relatedKind ? <section className="crm-sheet-related">
        <h3>{title}</h3>
        <p>{formatDate(related.recorded_on)} · {related.practitioner}</p>
        <dl>{Object.entries(definition.fields).filter(([key]) => related.data[key] !== null && related.data[key] !== undefined && related.data[key] !== "").map(([key, field]) => <div key={key}>
          <dt>{t("optical.field." + key) === "optical.field." + key ? field.label : t("optical.field." + key)}</dt>
          <dd>{typeof related.data[key] === "boolean" ? t(related.data[key] ? "common.yes" : "common.no") : related.data[key]} {field.unit}</dd>
        </div>)}</dl>
      </section> : <OpticalForm
        key={kind + ":" + (editing === "new" ? "new" : (editing || shown)?.id ?? 0) + ":" + (editing ? "edit" : "read") + ":" + (shown?.version ?? 0)}
        customerId={customer.id}
        customerName={customer.first_name + " " + customer.last_name}
        definition={definition}
        record={editing === "new" ? undefined : editing || shown || undefined}
        onClose={() => setEditor(null)}
        onSaved={(saved) => { setSelected(saved); setPage(1); setEditor(null); refresh(); }}
        lensTab={lensTab}
        onLensTab={setLensTab}
        lensCommands={kind === "contact_lens" && !related && canWrite ? <>
          <button type="button" className="crm-sheet-command" disabled={busy} onClick={() => setEditor("new")}>{t("optical.sheetUi.new")}</button>
          <button type="button" className="crm-sheet-command" disabled={busy || record?.status !== "draft" || !permitted("optical.edit")} onClick={() => { if (record) setEditor(record); }}>{t("common.edit")}</button>
        </> : undefined}
        onLensDocuments={onLensDocuments}
        registerSaveAndLeave={editing ? registerSaveAndLeave : undefined}
        inline
        readOnly={!editing}
      />
    )}
    {!shown && !editing && !records.loading && !records.error && <p className="crm-sheet-status">{t("optical.care.emptyRecords", { kind: title.toLocaleLowerCase() })}</p>}
    {shown && !editing && <div className="crm-sheet-audit">
      {shown.amends_id && <p>{t("optical.care.amendsRecord", {id: shown.amends_id})}: {shown.amendment_reason}</p>}
      {shown.amendment?.status === "finalized" && <p>{t("optical.care.supersededBy", { id: shown.amendment.id })}</p>}
      <div className="crm-sheet-tools">
        {shown.source_record_id && <button type="button" className="crm-sheet-command" disabled={busy} onClick={() => void open(shown.source_record_id!, true)}>{t("optical.care.openSourceRecord", { id: shown.source_record_id })}</button>}
        {shown.amendment && <button type="button" className="crm-sheet-command" disabled={busy} onClick={() => void open(shown.amendment!.id, !!related)}>{t("optical.care.openAmendment", { id: shown.amendment.id })}</button>}
        {!related && active && permitted("optical.finalize") && shown.status === "draft" && <button className="crm-sheet-command" type="button" disabled={busy} onClick={() => void stage("finalize")}>{t("optical.care.finalizeLock")}</button>}
        {!related && canWrite && permitted("reminders.write") && shown.status === "finalized" && shown.amendment?.status !== "finalized" && <Link className="crm-sheet-command" to={"/reminders?" + new URLSearchParams({customer: String(customer.id),kind: kind === "contact_lens" ? "contact_lens" : "checkup",care:String(shown.id),create:"1"})}>{t(kind === "contact_lens" ? "ops.contact_lens" : "ops.nextCheckup")}</Link>}
      </div>
      {!related && canWrite && shown.status === "finalized" && !shown.amendment && <details className="crm-sheet-extra">
        <summary>{t("optical.care.createAmendment")}</summary>
        <label htmlFor={"optical-amend-" + kind}>{t("optical.care.amendmentReason")}</label>
        <textarea id={"optical-amend-" + kind} value={reason} maxLength={2000} onChange={(event) => setReason(event.target.value)} />
        <button className="crm-sheet-command" type="button" disabled={busy || reason.trim().length < 3} onClick={() => void stage("amend")}>{t("optical.care.createAmendment")}</button>
      </details>}
    </div>}
    {!!records.data?.data.length && <nav className="crm-sheet-records" aria-label={t("optical.sheetUi.datedRecords")}>
      {page > 1 && <button className="crm-sheet-command" type="button" disabled={!!editing || busy || records.loading} onClick={() => movePage(-1)}>{t("optical.care.previousRecords")}</button>}
      {records.data.data.map((entry) => <button type="button" key={entry.id}
        aria-current={!related && currentKey === entry.id ? "true" : undefined}
        title={t("optical.care.recordRef", {id:entry.id,revision:entry.revision}) + " · " + entry.practitioner}
        disabled={!!editing || busy}
        onClick={() => void open(entry.id)}>{formatDate(entry.recorded_on)} <span>#{entry.id}</span></button>)}
      {page < records.data.last_page && <button className="crm-sheet-command" type="button" disabled={!!editing || busy || records.loading} onClick={() => movePage(1)}>{t("optical.care.nextRecords")}</button>}
    </nav>}
  </section>;
}
