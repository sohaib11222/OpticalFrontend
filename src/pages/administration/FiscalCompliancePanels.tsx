import { useSearchParams } from "react-router-dom";
import { FiscalDraftWorkbench, type FiscalDocumentKind } from "./FiscalDraftWorkbench";
import { CrmLoading } from "@/components/ui/crm-loading";
import { useId, useRef, useState } from "react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useTranslation, type TranslateFn } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
type FiscalDocument = { id: number; document_type: string; status: string; number?: string | null; amount_minor: number; currency: string; price_decimals: number; version: number; payload?: { lines?: { description?: string }[] }; customer?: { first_name: string; last_name: string } | null; order?: { number: string } | null };
type Compliance = { id: number; code: string; area: string; title: string; status: string; evidence?: string | null; version: number; reviewed_at?: string | null };
const money = (minor: number, currency: string, decimals: number) => new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 10 ** decimals);
const administrationStatus = (t: TranslateFn, value: string) => t(`admin.status.${value === "ready" ? "finalized" : value}`);
import "./fiscal-compliance-desktop.css";

export function FiscalDocuments({businessMode=false, documentKind}: {businessMode?:boolean;documentKind?:FiscalDocumentKind} = {}) {
  const [params]=useSearchParams();
  if (businessMode || params.get("structured")==="1") return <FiscalDraftWorkbench businessMode={businessMode} documentKind={documentKind}/>;
  return <LegacyFiscalDocuments/>;
}

function LegacyFiscalDocuments() {
  const { user } = useSession(); const canWrite = Boolean(user?.permissions.includes("fiscal.write")); const [params,setParams]=useSearchParams(); const requested=params.get("document"); const recordId=requested && /^\d+$/.test(requested) && Number(requested)>0 ? requested : null; const documents = useApiResource<Page<FiscalDocument>>("/administration/fiscal-documents"+(recordId ? "?id="+recordId : "")); const [draft, setDraft] = useState({ document_type: "invoice", amount: "", description: "" });
  const { t, translateError, language } = useTranslation();
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const begin = () => { if (pendingRef.current) return false; pendingRef.current = true; setPending(true); return true; };
  const end = () => { pendingRef.current = false; setPending(false); };
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = documents.data?.data.find(item => item.id === selectedId) ?? documents.data?.data[0];
  const create = async () => { if (!begin()) return; try { await api.post("/administration/fiscal-documents", { document_type: draft.document_type, amount: draft.amount, payload: { lines: [{ description: draft.description, amount: draft.amount }] } }); setDraft({ document_type: "invoice", amount: "", description: "" }); documents.reload(); toast.success(t("admin.fiscalDraftCreated")); } catch (e) { toast.error(e instanceof Error ? translateError(e.message) : t("admin.fiscalCreateFailed")); } finally { end(); } };
  const finalize = async (document: FiscalDocument) => { if (!begin()) return; try { await api.post(`/administration/fiscal-documents/${document.id}/finalize`, { version: document.version }); documents.reload(); toast.success(t("admin.fiscalIdentifierAssigned")); } catch (e) { toast.error(e instanceof Error ? translateError(e.message) : t("admin.fiscalFinalizeFailed")); } finally { end(); } };
  return <div className="crm-fiscal-compliance" data-panel="fiscal"><Card className="crm-fc-actions"><CardHeader><CardTitle>{t("admin.createDraft")}</CardTitle></CardHeader><CardContent className="crm-fc-form"><Select label={t("admin.type")} value={draft.document_type} onChange={(v) => setDraft((d) => ({ ...d, document_type: v }))} options={[["invoice", t("admin.invoiceType.invoice")], ["receipt", t("admin.invoiceType.receipt")], ["credit_note", t("admin.invoiceType.credit_note")]]} /><Field label={t("admin.lineDescription")} value={draft.description} onChange={(v) => setDraft((d) => ({ ...d, description: v }))} /><Field label={t("admin.totalAmount")} type="number" value={draft.amount} onChange={(v) => setDraft((d) => ({ ...d, amount: v }))} /><div className="crm-fc-primary"><Button disabled={pending || documents.loading || !canWrite || !draft.description || !draft.amount} onClick={() => void create()}>{t("admin.createDraft")}</Button></div></CardContent></Card><Card className="crm-fc-register"><CardHeader><CardTitle>{t("admin.fiscalTitle")}</CardTitle></CardHeader><CardContent>
      {documents.loading && <CrmLoading label={t("common.loading")} />}
      {documents.error && <div role="alert"><p>{translateError(documents.error)}</p><Button variant="outline" onClick={documents.reload}>{t("common.retry")}</Button></div>}
      {!documents.loading && !documents.error && documents.data?.data.length === 0 && <p role="status">{t("common.noResults")}</p>}{selected && <RecordSummary rows={[
        [t("admin.type"), t("admin.invoiceType." + selected.document_type)],
        [t("admin.lineDescription"), selected.payload?.lines?.[0]?.description ?? "-"],
        [t("admin.amount"), money(selected.amount_minor, selected.currency, selected.price_decimals)],
        [t("common.status"), administrationStatus(t, selected.status)],
        [t("admin.number"), selected.number ?? "-"],
        [language === "it" ? "Versione" : "Version", selected.version],
      ]} />}
      <p className="mb-4 text-sm text-muted-foreground">{t("admin.fiscalNote")}</p><div className="flex flex-wrap gap-2 mb-2"><Button size="sm" variant="outline" disabled={!canWrite} onClick={()=>setParams(p=>{const next=new URLSearchParams(p);next.set("structured","1");next.set("newDocument","1");next.delete("document");return next;})}>{language==="it"?"Nuovo documento":"New Document"}</Button>{selected&&<Button size="sm" variant="outline" onClick={()=>setParams(p=>{const next=new URLSearchParams(p);next.set("structured","1");next.delete("editDocument");next.delete("newDocument");next.set("document",String(selected.id));return next;})}>{language==="it"?"Dettagli documento":"Document details"}</Button>}{selected?.status==="draft"&&<Button size="sm" variant="outline" disabled={!canWrite} onClick={()=>setParams(p=>{const next=new URLSearchParams(p);next.set("structured","1");next.set("editDocument","1");next.set("document",String(selected.id));return next;})}>{language==="it"?"Modifica documento":"Edit Document"}</Button>}</div>{recordId && <Button size="sm" variant="outline" onClick={()=>setParams(p=>{const next=new URLSearchParams(p);next.delete("document");return next;})}>{t("common.all")}</Button>}<Table><TableHeader><TableRow><TableHead>{t("admin.number")}</TableHead><TableHead>{t("admin.type")}</TableHead><TableHead>{t("admin.customerOrder")}</TableHead><TableHead className="crm-fc-money">{t("admin.amount")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead /></TableRow></TableHeader><TableBody>{documents.data?.data.map((d) => <TableRow key={d.id}><TableCell><button type="button" className="crm-fc-select-record" aria-pressed={selected?.id === d.id} onClick={() => setSelectedId(d.id)}>{d.number || t("admin.draft")}</button></TableCell><TableCell>{t(`admin.invoiceType.${d.document_type}`)}</TableCell><TableCell>{d.customer ? `${d.customer.first_name} ${d.customer.last_name}` : d.order?.number || "-"}</TableCell><TableCell className="crm-fc-money">{money(d.amount_minor, d.currency, d.price_decimals)}</TableCell><TableCell><Badge variant="secondary">{administrationStatus(t, d.status)}</Badge></TableCell><TableCell>{canWrite && d.status === "draft" && <Button size="sm" variant="outline" disabled={pending || documents.loading} onClick={() => void finalize(d)}>{t("admin.finalize")}</Button>}</TableCell></TableRow>)}</TableBody></Table></CardContent></Card></div>;
}

export function ComplianceRegister() {
  const { user } = useSession(); const canWrite = Boolean(user?.permissions.includes("compliance.write")); const records = useApiResource<Page<Compliance>>("/administration/compliance"); const [draft, setDraft] = useState({ code: "", area: "privacy", title: "", status: "not_started", evidence: "" });
  const { t, translateError } = useTranslation();
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = records.data?.data.find(item => item.id === selectedId) ?? records.data?.data[0];
  const save = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true; setPending(true);
    try { await api.post("/administration/compliance", { ...draft, evidence: draft.evidence || null }); setDraft({ code: "", area: "privacy", title: "", status: "not_started", evidence: "" }); records.reload(); toast.success(t("admin.complianceSaved")); } catch (e) { toast.error(e instanceof Error ? translateError(e.message) : t("admin.complianceSaveFailed")); } finally { pendingRef.current = false; setPending(false); } };
  return <div className="crm-fiscal-compliance" data-panel="compliance"><Card className="crm-fc-actions"><CardHeader><CardTitle>{t("admin.addRecord")}</CardTitle></CardHeader><CardContent className="crm-fc-form"><Field label={t("admin.controlCode")} value={draft.code} onChange={(v) => setDraft((d) => ({ ...d, code: v }))} /><Select label={t("admin.area")} value={draft.area} onChange={(v) => setDraft((d) => ({ ...d, area: v }))} options={["privacy", "fiscal", "security", "retention", "operations"].map((value) => [value, t(`admin.area.${value}`)])} /><Select label={t("common.status")} value={draft.status} onChange={(v) => setDraft((d) => ({ ...d, status: v }))} options={["not_started", "in_progress", "reviewed", "approved", "not_applicable"].map((value) => [value, t(`admin.compliance.${value}`)])} /><div ><Field label={t("admin.controlTitle")} value={draft.title} onChange={(v) => setDraft((d) => ({ ...d, title: v }))} /></div><div ><Field label={t("admin.evidence")} value={draft.evidence} onChange={(v) => setDraft((d) => ({ ...d, evidence: v }))} /></div><div className="crm-fc-primary"><Button disabled={pending || records.loading || !canWrite || !draft.code || !draft.title} onClick={() => void save()}>{t("admin.addRecord")}</Button></div></CardContent></Card><Card className="crm-fc-register"><CardHeader><CardTitle>{t("admin.complianceTitle")}</CardTitle></CardHeader><CardContent>
      {records.loading && <CrmLoading label={t("common.loading")} />}
      {records.error && <div role="alert"><p>{translateError(records.error)}</p><Button variant="outline" onClick={records.reload}>{t("common.retry")}</Button></div>}
      {!records.loading && !records.error && records.data?.data.length === 0 && <p role="status">{t("common.noResults")}</p>}{selected && <RecordSummary rows={[
        [t("admin.controlCode"), selected.code],
        [t("admin.area"), t("admin.area." + selected.area)],
        [t("admin.controlTitle"), selected.title],
        [t("common.status"), t("admin.compliance." + selected.status)],
        [t("admin.evidence"), selected.evidence || "-"],
      ]} />}
      <Table><TableHeader><TableRow><TableHead>{t("lab.code")}</TableHead><TableHead>{t("admin.area")}</TableHead><TableHead>{t("admin.control")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead>{t("admin.evidence")}</TableHead></TableRow></TableHeader><TableBody>{records.data?.data.map((r) => <TableRow key={r.id}><TableCell><button type="button" className="crm-fc-select-record" aria-pressed={selected?.id === r.id} onClick={() => setSelectedId(r.id)}>{r.code}</button></TableCell><TableCell>{t(`admin.area.${r.area}`)}</TableCell><TableCell>{r.title}</TableCell><TableCell><Badge variant="secondary">{t(`admin.compliance.${r.status}`)}</Badge></TableCell><TableCell>{r.evidence || "-"}</TableCell></TableRow>)}</TableBody></Table></CardContent></Card></div>;
}


function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  const id = useId();
  return <div><Label htmlFor={id}>{label}</Label><Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  const id = useId();
  return <div><Label htmlFor={id}>{label}</Label><select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></div>;
}


function RecordSummary({ rows }: { rows: [string, string | number][] }) {
  return <dl className="crm-fc-summary">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>;
}