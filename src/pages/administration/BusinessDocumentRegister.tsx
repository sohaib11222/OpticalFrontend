import { shopCalendarToday } from "@/lib/shop-calendar-date";
import { cloneElement, useEffect, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { CrmLoading } from "@/components/ui/crm-loading";
import { SessionFileLink } from "@/components/SessionMedia";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DocumentUpload from "@/pages/documents/DocumentUpload";
import type { Page } from "../../../../contracts/customers";
import type { PrivateDocument } from "../../../../contracts/documents";
import "./business-document-register.css";
import { decimalMinor, totalsFor, type EntryLine } from "./business-document-math";

type Localize = (en: string, it: string) => string;
type FieldType = "text" | "long_text" | "number" | "date" | "boolean";
type TemplateField = { key: string; label: string; label_it: string; type: FieldType; required: boolean };
type Template = { id: number; code: string; label: string; label_it: string; active: boolean; version: number; fields: TemplateField[] };
type Source = { id: number; type: string; label: string; status: string; href: string; amount?: string | null; quantity?: number | null; currency?: string | null };
type Value = string | number | boolean;
type Attachment = { id: number; original_name: string };
type Identity = { name: string; address?: string | null; vat_number?: string | null; fiscal_code?: string | null };
type Party = Identity & { type: "none" | "customer" | "supplier" | "external"; id?: number | null };
type DocumentLine = { reference?: string | null; description: string; quantity?: number | null; unit_price?: string | null; vat_basis_points?: number | null; net?: string | null; vat?: string | null; gross?: string | null; source_amount?: string | null };
type PaymentDetails = { method?: string | null; terms?: string | null; due_on?: string | null; paid_on?: string | null };
type DocumentDetails = { company: Identity; party?: Party | null; lines?: DocumentLine[]; payment?: PaymentDetails | null; totals?: {net:string;vat:string;gross:string} | null; source_derived?: boolean; company_from_source?: boolean; party_restricted?: boolean; lines_read_only?: boolean };
type Record = {
  id: number; type: string; number: string; document_on: string; counterparty?: string | null; notes?: string | null;
  amount?: string | number | null; currency?: string | null; price_decimals?: number; details?: DocumentDetails | null; source?: Source | null; attachment?: Attachment | null;
  template?: Template | null; template_id?: number | null; template_values?: { [key: string]: Value } | null; version: number; status: string;
};
const base = "/administration/business-documents";
const templateBase = "/administration/business-document-types";

const names: { [key: string]: [string, string] } = {
  retail_invoice: ["Retail invoice", "Fattura al dettaglio"], wholesale_invoice: ["Wholesale invoice", "Fattura all’ingrosso"],
  sales_credit_note: ["Sales credit note", "Nota di credito vendite"], quotation: ["Quotation", "Preventivo"],
  payment_receipt: ["Payment receipt", "Quietanza"], professional_receipt: ["Professional receipt", "Ricevuta professionale"],
  outgoing_ddt: ["Outgoing delivery note", "DDT di trasporto in uscita"], wholesale_ddt: ["Wholesale delivery note", "DDT all’ingrosso"],
  receiving_report: ["Receiving report", "Report di carico"], supplier_return: ["Supplier return", "Reso fornitore"],
  location_transfer: ["Location transfer", "Trasferimento tra sedi"], internal_movement: ["Internal movement", "Movimento interno"],
  internal_document: ["Internal document", "Documento interno"]
};
const sourceNames: { [key: string]: [string, string] } = {
  fiscal_document: ["Fiscal document", "Documento fiscale"], order: ["Order / quotation", "Ordine / preventivo"],
  payment: ["Payment", "Pagamento"], stock_movement: ["Stock movement", "Movimento di magazzino"],
  stock_transfer: ["Stock transfer", "Trasferimento"], purchase_order: ["Purchase order", "Ordine di acquisto"]
};
const fiscalTypes = ["retail_invoice", "wholesale_invoice", "sales_credit_note", "professional_receipt"];
const salesTypes = [...fiscalTypes, "quotation", "payment_receipt"];
const sourceChoices: { [key: string]: string[] } = {
  retail_invoice: ["fiscal_document", "order"], wholesale_invoice: ["fiscal_document", "order"], sales_credit_note: ["fiscal_document"],
  quotation: ["order"], payment_receipt: ["payment"], professional_receipt: ["fiscal_document"], outgoing_ddt: ["order", "stock_movement", "stock_transfer"],
  wholesale_ddt: ["order", "stock_movement", "stock_transfer"], receiving_report: ["stock_movement", "purchase_order", "stock_transfer"],
  supplier_return: ["stock_movement"], location_transfer: ["stock_transfer"], internal_movement: ["stock_movement"], internal_document: []
};
const sourcePermission: { [key: string]: string } = {
  fiscal_document: "fiscal.read", order: "orders.read", payment: "payments.read", stock_movement: "stock.read", stock_transfer: "stock.read", purchase_order: "procurement.read"
};
const titleFor = (type: string, l: Localize) => names[type] ? l(...names[type]) : type;
const textOf = (x: { label: string; label_it: string }, l: Localize) => l(x.label, x.label_it || x.label);
const qp = (query: { [key: string]: string | number }) => new URLSearchParams(Object.entries(query).filter(([,v]) => v !== "").map(([k, v]) => [k, String(v)])).toString();
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="fa-panel" aria-label={title}><h2>{title}</h2>{children}</section>;
}
function Field({ label, children }: { label: string; children: ReactElement<{ "aria-label"?: string }> }) { return <label className="fa-field"><span>{label}</span>{cloneElement(children, { "aria-label": label })}</label>; }
function Status({ resource, empty, l }: { resource: { loading: boolean; error: string; reload: () => void }; empty?: boolean; l: Localize }) {
  const { translateError } = useTranslation();
  return <>{resource.loading && <CrmLoading label={l("Loading…", "Caricamento…")} />}{resource.error && <div role="alert" className="fa-message">{translateError(resource.error)} <button className="fa-command" type="button" onClick={resource.reload}>{l("Retry", "Riprova")}</button></div>}{!resource.loading && !resource.error && empty && <p className="fa-message">{l("No matching records.", "Nessun risultato.")}</p>}</>;
}
function Pagination({ page, last, setPage, l }: { page: number; last: number; setPage: (p: number) => void; l: Localize }) {
  return <div className="bd-actions"><button type="button" className="fa-command" disabled={page <= 1} onClick={() => setPage(page - 1)}>{l("Previous", "Precedente")}</button><span>{page} / {Math.max(1, last)}</span><button type="button" className="fa-command" disabled={page >= last} onClick={() => setPage(page + 1)}>{l("Next", "Successiva")}</button></div>;
}
function SourceLink({ source, l }: { source?: Source | null; l: Localize }) {
  // Only internal application routes supplied by the authorized server response.
  return source?.href && /^\/(?!\/)[\w/-]+(?:\?[^#]*)?(?:#.*)?$/.test(source.href) ? <Link className="fa-command bd-link" to={source.href}>{l("Open source", "Apri origine")}</Link> : null;
}
function sourceWorkflow(type: string, has: (p: string) => boolean) {
  if (type === "quotation" && has("orders.read")) return "/orders";
  if (type === "payment_receipt" && has("payments.read")) return "/payments";
  if (fiscalTypes.includes(type) && has("fiscal.read")) return "/administration?tab=fiscal";
  if (["outgoing_ddt", "wholesale_ddt"].includes(type) && has("orders.read")) return "/orders";
  if (type === "receiving_report" && has("procurement.read")) return "/inventory/operations?section=orders";
  if (["supplier_return", "location_transfer", "internal_movement"].includes(type) && has("stock.read")) return "/inventory/operations";
  return null;
}
function TemplateValueFields({ fields, values, change, l, readOnly }: { fields: TemplateField[]; values: { [key: string]: Value }; change: (key: string, value: Value) => void; l: Localize; readOnly?: boolean }) {
  return <>{fields.map((f,i) => <Field key={f.key + "-" + i} label={textOf(f, l) + (f.required ? " *" : "")}>
    {f.type === "boolean" ? <select required={f.required} disabled={readOnly} value={values[f.key] === undefined ? "" : String(values[f.key])} onChange={e => change(f.key, e.target.value === "" ? "" : e.target.value === "true")}><option value="">{l("Not specified", "Non specificato")}</option><option value="true">{l("Yes", "Sì")}</option><option value="false">{l("No", "No")}</option></select>
      : f.type === "long_text" ? <textarea value={String(values[f.key] ?? "")} required={f.required} disabled={readOnly} onChange={e => change(f.key, e.target.value)} rows={2} />
      : <input type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} step={f.type === "number" ? "any" : undefined} required={f.required} disabled={readOnly} value={String(values[f.key] ?? "")} onChange={e => change(f.key, f.type === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)} />}
  </Field>)}</>;
}
const emptyLine = (): EntryLine => ({reference:"",description:"",quantity:"1",unit_price:"",vat:""});
function DocumentEditor({ type, record, onClose, onSaved, l, has, documentMode }: { type: string; record?: Record; onClose: () => void; onSaved: (id: number) => void; l: Localize; has: (p: string) => boolean; documentMode?: boolean }) {
  const { translateError } = useTranslation();
  const { user } = useSession();
  const [number, setNumber] = useState(record?.number ?? "");
  const [date, setDate] = useState(record?.document_on?.slice(0, 10) ?? shopCalendarToday(user?.shop?.timezone));
  const [party, setParty] = useState(record?.counterparty ?? "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [amount, setAmount] = useState(record?.amount == null ? "" : String(record.amount));
  const shop=user?.shop;
  const currency=record?.currency ?? shop?.currency ?? "EUR";
  const digits=record?.price_decimals ?? new Intl.NumberFormat("en",{style:"currency",currency}).resolvedOptions().maximumFractionDigits ?? 2;
  const canPrice=salesTypes.includes(type)||has("financial.cost");
  const [company,setCompany]=useState<Identity>(record?.details?.company ?? {name:shop?.name??"",address:[shop?.address_line1,shop?.address_line2,shop?.postal_code,shop?.city,shop?.country].filter(Boolean).join(", "),vat_number:"",fiscal_code:""});
  const [partyIdentity,setPartyIdentity]=useState<Party>(record?.details?.party ?? {type:"external",name:record?.counterparty??"",address:"",vat_number:"",fiscal_code:""});
  const [partySearch,setPartySearch]=useState("");
  const [partyPage,setPartyPage]=useState(1);
  const parties=useApiResource<{data: {id:number;name?:string;first_name?:string;last_name?:string;billing_name?:string;address?:string;billing_street_address?:string;billing_city?:string;billing_postal_code?:string;vat_number?:string;tax_code?:string;billing_vat_number?:string;billing_fiscal_code?:string}[];last_page?:number;meta?:{last_page:number}}>(partyIdentity.type==="customer"&&has("customers.read")?"/customers?"+qp({search:partySearch,page:partyPage,per_page:20,status:"active"}):partyIdentity.type==="supplier"&&has("suppliers.read")?"/suppliers?"+qp({search:partySearch,page:partyPage,kind:"supplier"}):null);
  const [entryLines,setEntryLines]=useState<EntryLine[]>((record?.details?.lines??[]).map(line=>({reference:line.reference??"",description:line.description,quantity:String(line.quantity??1),unit_price:line.unit_price??"",vat:line.vat_basis_points==null?"":String(line.vat_basis_points/100)})));
  const [payment,setPayment]=useState<PaymentDetails>(record?.details?.payment??{method:"",terms:"",due_on:""});
  const lineTotals=totalsFor(entryLines,digits);
  const changeLine=(index:number,key:keyof EntryLine,value:string)=>setEntryLines(old=>old.map((row,i)=>i===index?{...row,[key]:value}:row));
  const changeIdentity=(key:keyof Identity,value:string)=>setCompany(old=>({...old,[key]:value}));
  const masterParty=partyIdentity.type==="customer"||partyIdentity.type==="supplier";
  const hiddenParty=!!record?.details?.party_restricted;
  const hiddenLines=!!record?.details?.lines_read_only;
  const options = (sourceChoices[type] ?? []).filter(s => has(sourcePermission[s]));
  const [sourceType, setSourceType] = useState(record?.source?.type ?? options[0] ?? "");
  const [source, setSource] = useState<Source | null>(record?.source ?? null);
  const [sourceSearch, setSourceSearch] = useState("");
  const [sourcePage, setSourcePage] = useState(1);
  const sources = useApiResource<Page<Source>>(sourceType ? base + "/sources?" + qp({ type, source_type: sourceType, q: sourceSearch, page: sourcePage }) : null);
  const [attachment, setAttachment] = useState<Attachment | null>(record?.attachment ?? null);
  const [attachSearch, setAttachSearch] = useState("");
  const [attachPage, setAttachPage] = useState(1);
  const files = useApiResource<Page<PrivateDocument>>(has("files.read") ? "/documents?" + qp({ search: attachSearch, page: attachPage, category: "document", scan_status: "clean", archived: 0 }) : null);
  const [upload, setUpload] = useState(false);
  const uploadOpener = useRef<HTMLButtonElement | null>(null);
  const templates = useApiResource<{data: Template[]}>(type === "internal_document" ? templateBase : null);
  const [templateId, setTemplateId] = useState(record?.template?.id ?? record?.template_id ?? null);
  const [values, setValues] = useState<{ [key: string]: Value }>(record?.template_values ?? {});
  const template = record?.template?.id === templateId ? record.template : templates.data?.data.find(t => t.id === templateId);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const workflow = sourceWorkflow(type, has);
  const requiresInternalMetadata = ["internal_document","supplier_return","location_transfer","internal_movement"].includes(type) && !templateId;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (locked.current) return;
    if (type === "receiving_report" && !source) { setError(l("Select a posted receipt first.", "Selezionare prima un carico confermato.")); return; }
    if (!source && !hiddenLines && !lineTotals) {setError(l("Check line descriptions, quantities, pricing and VAT.","Controllare descrizioni, quantità, prezzi e IVA."));return;}
    if (!source && masterParty && !partyIdentity.id) {setError(l("Choose a counterparty.","Selezionare una controparte."));return;}
    setBusy(true); locked.current = true; setError("");
    try {
      const body = { type, number, document_on: date, counterparty: party || null, notes: notes || null,
        amount: source ? null : lineTotals?.gross ?? (amount === "" ? null : amount), source_type: source?.type ?? null, source_id: source?.id ?? null,
        details:{ company:{name:company.name,address:company.address||null,vat_number:company.vat_number||null,fiscal_code:company.fiscal_code||null},
          ...(!source&&!hiddenParty?{party:masterParty?{type:partyIdentity.type,id:partyIdentity.id}:{type:partyIdentity.type==="none"||!party.trim()?"none":"external",name:party||null,address:partyIdentity.address||null,vat_number:partyIdentity.vat_number||null,fiscal_code:partyIdentity.fiscal_code||null}}:{}),
          ...(!source&&!hiddenLines?{lines:entryLines.map(row=>({reference:row.reference||null,description:row.description,quantity:Number(row.quantity),unit_price:canPrice?row.unit_price||null:null,vat_basis_points:canPrice&&row.vat!==""?Number(decimalMinor(row.vat,2)):null}))}:{}),
          ...(!source?{payment:{method:payment.method||null,terms:payment.terms||null,due_on:payment.due_on||null}}:{})},
        ...(attachment ? {attachment_id:attachment.id} : {}), template_id: templateId, template_values: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "")), ...(record ? {version: record.version} : {}) };
      const result = await api.request<{data: Record}>(record ? base + "/" + record.id : base, { method: record ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast.success(l("Document registered.", "Documento registrato."));
      onSaved(result.data.id);
    } catch (e) { setError(translateError(e instanceof Error ? e.message : l("Registration failed.", "Registrazione non riuscita."))); }
    finally { locked.current = false; setBusy(false); }
  };
  return <Panel title={record ? l("Edit registered document", "Modifica documento registrato") : l("Register document", "Registra documento")}>
    <form className="fa-right bd-editor bd-document-editor" onSubmit={save}><fieldset disabled={busy}>
      <div className="bd-form-fields"><Field label={l("Document type", "Tipo documento")}><input readOnly value={titleFor(type, l)} /></Field><Field label={l("Document number", "Numero documento")}><input value={number} onChange={e => setNumber(e.target.value)} required maxLength={100} /></Field><Field label={l("Document date", "Data documento")}><input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field>
      
      
      <Field label={salesTypes.includes(type) ? l("Customer / company", "Cliente / azienda") : l("Destination / counterparty", "Destinazione / controparte")}><input maxLength={200} required={requiresInternalMetadata&&!source&&!hiddenParty} value={party} readOnly={!!source||masterParty||hiddenParty} onChange={e => setParty(e.target.value)} /></Field>
      {canPrice && <Field label={l("Recorded document amount", "Importo documento registrato")}><input type="number" min="0" step={1/10**digits} value={source?.amount ?? lineTotals?.gross ?? amount} readOnly={!!source||lineTotals?.gross!=null||hiddenLines} onChange={e => setAmount(e.target.value)} /></Field>}
      <Field label={l("Reference / notes", "Riferimento / note")}><textarea rows={3} maxLength={4000} required={requiresInternalMetadata} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
      {type === "internal_document" && <>
        <Field label={l("Document template", "Modello documento")}><select disabled={!!record} value={templateId ?? ""} onChange={e => { setTemplateId(e.target.value ? Number(e.target.value) : null); setValues({}); }}><option value="">{l("Generic internal document", "Documento interno generico")}</option>{record?.template && !templates.data?.data.some(t => t.id === record.template?.id) && <option value={record.template.id}>{textOf(record.template, l)}</option>}{templates.data?.data.filter(t => t.active || t.id === templateId).map(t => <option value={t.id} key={t.id}>{textOf(t, l)}</option>)}</select></Field>
        <Status resource={templates} l={l} />
        {template && <><small>{l("Template version", "Versione modello")} {template.version}</small><TemplateValueFields fields={template.fields ?? []} values={values} change={(key, value) => setValues(v => ({...v, [key]:value}))} l={l} /></>}
      </>}
      </div><div className="bd-form-fields bd-form-section"><h3>{l("Linked operation", "Operazione collegata")}</h3>
      {options.length > 0 && <>
        <Field label={l("Source type", "Tipo origine")}><select disabled={!!record?.source} value={sourceType} onChange={e => { setSourceType(e.target.value); setSource(null); setSourcePage(1); setSourceSearch(""); }}><option value="">{l("No source", "Nessuna origine")}</option>{options.map(s => <option key={s} value={s}>{l(...sourceNames[s])}</option>)}</select></Field>
        {sourceType && <>
          <Field label={l("Find source", "Cerca origine")}><input value={sourceSearch} onChange={e => { setSourceSearch(e.target.value); setSourcePage(1); }} /></Field>
          <Field label={l("Source record", "Registrazione origine")}><select disabled={!!record?.source} required={type === "receiving_report"} value={source?.id ?? ""} onChange={e => setSource(sources.data?.data.find(s => s.id === Number(e.target.value)) ?? null)}><option value="">{l("Select existing operation", "Seleziona operazione esistente")}</option>{source && !sources.data?.data.some(s => s.id === source.id) && <option value={source.id}>{source.label}</option>}{sources.data?.data.map(s => <option value={s.id} key={s.id}>{s.label} · {s.status}</option>)}</select></Field>
          <Status resource={sources} l={l} empty={sources.data?.data.length === 0} /><Pagination page={sourcePage} last={sources.data?.last_page ?? 1} setPage={setSourcePage} l={l} />
        </>}
      </>}
      {source && <><SourceLink source={source} l={l} />{source.quantity != null && <small>{l("Source quantity", "Quantità origine")}: {source.quantity}</small>}{source.currency && <small>{l("Source currency", "Valuta origine")}: {source.currency}</small>}</>}
      {workflow && <Link className="fa-command bd-link" to={workflow}>{l("Open existing workflow", "Apri procedura esistente")}</Link>}
      </div>
      <div className="bd-form-fields bd-form-section">
        <h3>{l("Company and counterparty details", "Dati azienda e controparte")}</h3>
        {(["name","address","vat_number","fiscal_code"] as const).map(k=><Field key={k} label={k==="name"?l("Our company name","Nostra azienda"):k==="address"?l("Our company address","Indirizzo azienda"):k==="vat_number"?l("Our actual VAT number","Partita IVA azienda effettiva"):l("Our actual fiscal code","Codice fiscale azienda effettivo")}><input required={k==="name"} readOnly={!!record?.details?.company_from_source} value={company[k]??""} maxLength={k==="name"?200:k==="address"?1000:40} onChange={e=>changeIdentity(k,e.target.value)} /></Field>)}
        {!source&&!hiddenParty&&<>
          <Field label={l("Counterparty type","Tipo controparte")}><select value={partyIdentity.type} onChange={e=>{setPartyIdentity({type:e.target.value as Party["type"],name:""});setParty("");setPartyPage(1);setPartySearch("");}}><option value="external">{l("External company / person","Azienda / persona esterna")}</option><option value="none">{l("None","Nessuna")}</option>{has("customers.read")&&<option value="customer">{l("Existing customer","Cliente esistente")}</option>}{has("suppliers.read")&&<option value="supplier">{l("Existing supplier","Fornitore esistente")}</option>}</select></Field>
          {masterParty&&<><Field label={l("Find counterparty","Cerca controparte")}><input value={partySearch} onChange={e=>{setPartySearch(e.target.value);setPartyPage(1);}}/></Field>
            <Field label={l("Counterparty record","Anagrafica controparte")}><select value={partyIdentity.id??""} onChange={e=>{
              const row=parties.data?.data.find(x=>x.id===Number(e.target.value));
              if(!row){setParty("");setPartyIdentity(old=>({...old,id:null,name:""}));return;}
              const name=row.name||row.billing_name||[row.first_name,row.last_name].filter(Boolean).join(" ");
              setParty(name);setPartyIdentity(old=>({...old,id:row.id,name,address:row.address??[row.billing_street_address,row.billing_postal_code,row.billing_city].filter(Boolean).join(", "),vat_number:row.vat_number??row.billing_vat_number,fiscal_code:row.tax_code??row.billing_fiscal_code}));
            }}><option value="">{l("Select a record","Selezionare anagrafica")}</option>{partyIdentity.id&&!parties.data?.data.some(x=>x.id===partyIdentity.id)&&<option value={partyIdentity.id}>{partyIdentity.name}</option>}{parties.data?.data.map(row=><option key={row.id} value={row.id}>{row.name||row.billing_name||[row.first_name,row.last_name].filter(Boolean).join(" ")}</option>)}</select></Field>
            <Status resource={parties} l={l}/><Pagination page={partyPage} last={parties.data?.meta?.last_page??parties.data?.last_page??1} setPage={setPartyPage} l={l}/>
          </>}
          {partyIdentity.type!=="none"&&(["address","vat_number","fiscal_code"] as const).map(k=><Field key={k} label={k==="address"?l("Counterparty address","Indirizzo controparte"):k==="vat_number"?l("Counterparty VAT number","Partita IVA controparte"):l("Counterparty fiscal code","Codice fiscale controparte")}><input value={partyIdentity[k]??""} maxLength={k==="address"?1000:40} readOnly={masterParty} onChange={e=>setPartyIdentity(old=>({...old,[k]:e.target.value}))}/></Field>)}
        </>}
        {source&&<p className="bd-note">{l("Counterparty and source details are captured from the selected operation where authorized; the historical snapshot is read-only.","I dati della controparte e dell'origine sono acquisiti dall'operazione selezionata ove autorizzato; lo storico è in sola lettura.")}</p>}
        {hiddenParty&&<p className="bd-note">{l("Counterparty details are protected by permissions.","I dati della controparte sono protetti dai permessi.")}</p>}
      </div>
      <div className="bd-lines">
      <h3>{l("Document lines","Righe documento")}</h3>
      {source||hiddenLines?<><p className="bd-note">{source?l("Source quantities and prices are authoritative and cannot be edited here.","Quantità e prezzi di origine non sono modificabili qui."):l("Existing financial rows are protected and retained.","Le righe finanziarie esistenti sono protette e conservate.")}</p>{record?.details?.lines&&<ReadOnlyLines lines={record.details.lines} l={l} currency={currency}/>}</>:<>
        <div className="fa-table-scroll"><table aria-label={l("Document line items","Righe del documento")}><thead><tr><th>{l("Product / reference","Prodotto / riferimento")}</th><th>{l("Description","Descrizione")}</th><th>{l("Quantity","Quantità")}</th>{canPrice&&<><th>{l("Unit net","Unitario netto")}</th><th>{l("VAT %","IVA %")}</th><th>{l("Gross","Lordo")}</th></>}<th>{l("Actions","Azioni")}</th></tr></thead><tbody>
        {entryLines.map((row,i)=><tr key={i}>
          <td><input aria-label={l("Product or reference","Prodotto o riferimento")+" "+(i+1)} value={row.reference} maxLength={100} onChange={e=>changeLine(i,"reference",e.target.value)}/></td>
          <td><input aria-label={l("Line description","Descrizione riga")+" "+(i+1)} value={row.description} maxLength={1000} required onChange={e=>changeLine(i,"description",e.target.value)}/></td>
          <td><input aria-label={l("Line quantity","Quantità riga")+" "+(i+1)} value={row.quantity} type="number" min={1} max={1000000} step={1} required onChange={e=>changeLine(i,"quantity",e.target.value)}/></td>
          {canPrice&&<><td><input aria-label={l("Unit price","Prezzo unitario")+" "+(i+1)} value={row.unit_price} inputMode="decimal" onChange={e=>changeLine(i,"unit_price",e.target.value)}/></td><td><input aria-label={l("VAT rate","Aliquota IVA")+" "+(i+1)} value={row.vat} inputMode="decimal" onChange={e=>changeLine(i,"vat",e.target.value)}/></td><td>{totalsFor([row],digits)?.gross??"-"}</td></>}
          <td><button type="button" className="fa-command" onClick={()=>setEntryLines(old=>old.filter((_,n)=>n!==i))}>{l("Remove","Rimuovi")}</button></td>
        </tr>)}
        </tbody></table></div>
        <button type="button" className="fa-command" disabled={entryLines.length>=100} onClick={()=>setEntryLines(old=>[...old,emptyLine()])}>{l("Add line","Aggiungi riga")}</button>
        {canPrice&&<div className="bd-total-strip"><strong>{l("Net","Netto")}: {lineTotals?.net??"-"}</strong><strong>{l("VAT","IVA")}: {lineTotals?.vat??"-"}</strong><strong>{l("Gross","Lordo")}: {lineTotals?.gross??"-"} {lineTotals?.gross?currency:""}</strong></div>}
      </>}
      </div>
      <div className="bd-form-fields bd-form-section">
        <h3>{l("Payment context (register only)","Contesto pagamento (solo registro)")}</h3>
        {!source?<><Field label={l("Payment method","Metodo pagamento")}><select value={payment.method??""} onChange={e=>setPayment(old=>({...old,method:e.target.value}))}><option value="">{l("Not applicable / unspecified","Non applicabile / non specificato")}</option><option value="cash">{l("Cash","Contanti")}</option><option value="bank_transfer">{l("Bank transfer","Bonifico")}</option><option value="card">{l("Card","Carta")}</option><option value="cheque">{l("Cheque","Assegno")}</option><option value="direct_debit">{l("Direct debit","Addebito diretto")}</option><option value="cash_on_delivery">{l("Cash on delivery","Contrassegno")}</option><option value="other">{l("Other","Altro")}</option>{payment.method&&!["cash","bank_transfer","card","cheque","direct_debit","cash_on_delivery","other"].includes(payment.method)&&<option value={payment.method}>{payment.method}</option>}</select></Field><Field label={l("Payment terms","Condizioni pagamento")}><input value={payment.terms??""} maxLength={200} onChange={e=>setPayment(old=>({...old,terms:e.target.value}))}/></Field><Field label={l("Due date","Scadenza")}><input type="date" value={payment.due_on??""} onChange={e=>setPayment(old=>({...old,due_on:e.target.value}))}/></Field></>:<p className="bd-note">{l("Payment information comes only from the linked operation where applicable.","I dati di pagamento provengono solo dall'operazione collegata, ove applicabili.")}</p>}
      </div>
      {has("files.read") && <div className="bd-form-fields bd-form-section">
        <h3>{l("Private attachment", "Allegato privato")}</h3>
        <Field label={l("Find clean attachment", "Cerca allegato verificato")}><input value={attachSearch} onChange={e => { setAttachSearch(e.target.value); setAttachPage(1); }} /></Field>
        <Field label={l("Attachment", "Allegato")}><select value={attachment?.id ?? ""} onChange={e => { const file = files.data?.data.find(f => f.id === Number(e.target.value)); setAttachment(file ? {id: file.id, original_name:file.filename} : null); }}>{!record?.attachment && <option value="">{l("No attachment", "Nessun allegato")}</option>}{attachment && !files.data?.data.some(f => f.id === attachment.id) && <option value={attachment.id}>{attachment.original_name}</option>}{files.data?.data.filter(f => !f.archived_at && f.scan_status === "clean" && !f.customer_id && !f.optical_record_id).map(f => <option key={f.id} value={f.id}>{f.title || f.filename}</option>)}</select></Field>
        <Status resource={files} l={l} /><Pagination page={attachPage} last={files.data?.last_page ?? 1} setPage={setAttachPage} l={l} />
        {has("files.write") && <button type="button" ref={uploadOpener} className="fa-command" onClick={() => setUpload(true)}>{l("Upload private document", "Carica documento privato")}</button>}
        <small>{l("Only verified, unarchived documents without a customer assignment can be linked. Refresh after the safety scan.", "Si possono collegare solo documenti verificati, non archiviati e senza cliente assegnato. Aggiornare dopo la scansione.")}</small>
        <button type="button" className="fa-command" onClick={files.reload}>{l("Refresh attachments", "Aggiorna allegati")}</button>
      </div>}
      <p className="bd-note">{l("Register-only record. No new stock, sales, fiscal submission, or payment is posted.", "Registrazione documentale. Non genera movimenti di magazzino, vendite, invii fiscali o pagamenti.")}</p>
      <div className="bd-actions bd-editor-actions">{error && <p className="fa-error" role="alert">{error}</p>}
      <button type="submit" className="fa-command fa-primary" disabled={busy || type === "receiving_report" && !source}>{busy ? l("Saving…", "Salvataggio…") : documentMode ? l("Save Document","Salva documento") : record ? l("Save changes", "Salva modifiche") : l("Register external document", "Registra documento esterno")}</button>
      <button type="button" className="fa-command" onClick={onClose}>{l("Cancel", "Annulla")}</button>
    </div></fieldset></form>
    <DocumentUpload open={upload} onClose={() => setUpload(false)} onSaved={() => { setUpload(false); files.reload(); }} returnFocus={() => uploadOpener.current?.focus()} />
  </Panel>;
}
function TemplateEditor({ existing, onSaved, onClose, l }: { existing?: Template; onSaved: () => void; onClose: () => void; l: Localize }) {
  const { translateError } = useTranslation();
  const [code, setCode] = useState(existing?.code ?? "");
  const [label, setLabel] = useState(existing?.label ?? "");
  const [italian, setItalian] = useState(existing?.label_it ?? "");
  const [active, setActive] = useState(existing?.active ?? true);
  const [fields, setFields] = useState<TemplateField[]>(existing?.fields ?? []);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const change = (i: number, update: Partial<TemplateField>) => setFields(old => old.map((f, n) => n === i ? {...f, ...update} : f));
  const move = (i: number, by: number) => setFields(old => { const next = [...old]; [next[i], next[i+by]] = [next[i+by], next[i]]; return next; });
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (lock.current) return;
    if (new Set(fields.map(f => f.key)).size !== fields.length) { setError(l("Field keys must be unique.", "Le chiavi dei campi devono essere univoche.")); return; }
    lock.current = true; setBusy(true); setError("");
    try {
      await api.request(existing ? templateBase + "/" + existing.id : templateBase, {
        method: existing ? "PATCH" : "POST", body: JSON.stringify({ ...(existing ? {version:existing.version} : {code}), label, label_it: italian, active, fields })
      });
      toast.success(l("Template saved.", "Modello salvato.")); onSaved();
    } catch (e) { setError(translateError(e instanceof Error ? e.message : l("Could not save template.", "Impossibile salvare il modello."))); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Panel title={existing ? l("Edit template", "Modifica modello") : l("New template", "Nuovo modello")}>
    <form className="fa-right bd-editor bd-template-editor" onSubmit={save}><fieldset disabled={busy}>
      <p className="bd-note">{l("Existing documents retain their registered template version.", "I documenti esistenti conservano la versione registrata del modello.")}</p>
      <Field label={l("Template code", "Codice modello")}><input value={code} onChange={e => setCode(e.target.value)} readOnly={!!existing} required pattern="[a-z][a-z0-9_]*" maxLength={60}/></Field>
      <Field label={l("English label", "Descrizione inglese")}><input value={label} onChange={e => setLabel(e.target.value)} required maxLength={120}/></Field>
      <Field label={l("Italian label", "Descrizione italiana")}><input value={italian} onChange={e => setItalian(e.target.value)} required maxLength={120}/></Field>
      <label className="bd-check"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />{l("Active", "Attivo")}</label>
      <h3>{l("Template fields", "Campi modello")}</h3>
      {fields.map((f, i) => <div key={i} className="bd-template-field">
        <div className="bd-actions"><strong>{l("Field", "Campo")} {i + 1}</strong><button className="fa-command" type="button" disabled={i === 0} aria-label={l("Move field up", "Sposta campo su")} onClick={() => move(i, -1)}>↑</button><button className="fa-command" type="button" disabled={i === fields.length - 1} aria-label={l("Move field down", "Sposta campo giù")} onClick={() => move(i,1)}>↓</button><button className="fa-command" type="button" onClick={() => setFields(old => old.filter((_, n) => n !== i))}>{l("Remove", "Rimuovi")}</button></div>
        <Field label={l("Field key", "Chiave campo")}><input value={f.key} required pattern="[a-z][a-z0-9_]*" onChange={e => change(i, {key:e.target.value})}/></Field>
        <div className="bd-pair"><Field label={l("English label", "Descrizione inglese")}><input value={f.label} required onChange={e => change(i, {label:e.target.value})}/></Field><Field label={l("Italian label", "Descrizione italiana")}><input value={f.label_it} required onChange={e => change(i, {label_it:e.target.value})}/></Field></div>
        <Field label={l("Field type", "Tipo campo")}><select value={f.type} onChange={e => change(i, {type:e.target.value as FieldType})}><option value="text">{l("Text", "Testo")}</option><option value="long_text">{l("Long text", "Testo lungo")}</option><option value="number">{l("Number", "Numero")}</option><option value="date">{l("Date", "Data")}</option><option value="boolean">{l("Yes / No", "Sì / No")}</option></select></Field>
        <label className="bd-check"><input type="checkbox" checked={f.required} onChange={e => change(i, {required:e.target.checked})}/>{l("Required", "Obbligatorio")}</label>
      </div>)}
      <button type="button" className="fa-command" disabled={fields.length >= 40} onClick={() => setFields(old => [...old, {key:"", label:"", label_it:"", type:"text", required:false}])}>{l("Add field", "Aggiungi campo")}</button>
      <button type="button" className="fa-command" onClick={() => setPreview(true)}>{l("Preview template", "Anteprima modello")}</button>
      {error && <p role="alert" className="fa-error">{error}</p>}
      <button type="submit" className="fa-command fa-primary">{busy ? l("Saving…", "Salvataggio…") : l("Save template", "Salva modello")}</button>
      <button className="fa-command" type="button" onClick={onClose}>{l("Cancel", "Annulla")}</button>
    </fieldset></form>
    <Dialog open={preview} onOpenChange={setPreview}><DialogContent className="bd-preview"><DialogHeader><DialogTitle>{l("Template preview", "Anteprima modello")}</DialogTitle><DialogDescription>{l(label, italian) || l("Untitled template", "Modello senza nome")}</DialogDescription></DialogHeader><DialogBody><div className="crm-finance-desk bd-preview-fields"><TemplateValueFields fields={fields} values={{}} change={() => undefined} l={l} readOnly /></div></DialogBody><DialogFooter><button className="fa-command" type="button" onClick={() => setPreview(false)}>{l("Close", "Chiudi")}</button></DialogFooter></DialogContent></Dialog>
  </Panel>;
}
function TemplatesRegister({ l, write }: { l: Localize; write: boolean }) {
  const resource = useApiResource<{data: Template[]}>(templateBase);
  const [editing, setEditing] = useState<Template | "new" | null>(null);
  const rows = resource.data?.data ?? [];
  return <div className="fa-grid bd-grid"><div className="fa-left">
    <Panel title={l("Configurable document templates", "Modelli documenti configurabili")}>
      <div className="bd-actions">{write && <button type="button" className="fa-command fa-primary" onClick={() => setEditing("new")}>{l("New template", "Nuovo modello")}</button>}</div>
      <div className="fa-table-scroll"><table aria-label={l("Templates", "Modelli")}><thead><tr>{[l("Name", "Nome"), l("Area", "Area"), l("Fields", "Campi"), l("Status", "Stato"), l("Version", "Versione"), l("Action", "Azione")].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
        {rows.map(t => <tr key={t.id} data-selected={editing !== "new" && editing?.id === t.id}><td>{textOf(t, l)}<small>{t.code}</small></td><td>{l("Internal documents", "Documenti interni")}</td><td>{t.fields?.length ?? 0}</td><td>{t.active ? l("Active", "Attivo") : l("Inactive", "Inattivo")}</td><td>{t.version}</td><td>{write ? <button type="button" className="fa-command" onClick={() => setEditing(t)}>{l("Edit", "Modifica")}</button> : "—"}</td></tr>)}
      </tbody></table></div><Status resource={resource} l={l} empty={rows.length === 0}/>
    </Panel>
  </div>{editing ? <TemplateEditor key={editing === "new" ? "new" : editing.id + "-" + editing.version} existing={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); resource.reload(); }} l={l}/> : <Panel title={l("Template management", "Gestione modelli")}><p className="fa-message">{l("Choose a template to configure its labels, fields and availability. Cassa Malati is an optional document template, not an insurance service.", "Selezionare un modello per configurare descrizioni, campi e disponibilità. Cassa Malati è un modello facoltativo, non un servizio assicurativo.")}</p></Panel>}</div>;
}
function ReadOnlyLines({lines,l,currency}:{lines:DocumentLine[];l:Localize;currency?:string|null}) {
  if(!lines.length)return null;
  const prices=lines.some(line=>line.unit_price!=null||line.source_amount!=null||line.gross!=null);
  return <div className="fa-table-scroll"><table aria-label={l("Recorded document lines","Righe documento registrate")}><thead><tr><th>{l("Reference","Riferimento")}</th><th>{l("Description","Descrizione")}</th><th>{l("Quantity","Quantità")}</th>{prices&&<><th>{l("Recorded unit price","Prezzo unitario registrato")}</th><th>{l("VAT %","IVA %")}</th><th>{l("Recorded amount","Importo registrato")} {currency}</th></>}</tr></thead><tbody>{lines.map((row,i)=><tr key={i}><td>{row.reference||"-"}</td><td>{row.description}</td><td>{row.quantity??"-"}</td>{prices&&<><td>{row.unit_price??"-"}</td><td>{row.vat_basis_points==null?"-":row.vat_basis_points/100}</td><td>{row.gross??row.source_amount??"-"}</td></>}</tr>)}</tbody></table></div>;
}
function Details({ record, l, formatDate, write, print, onEdit, documentMode }: { record: Record; l: Localize; formatDate: (v: string) => string; write: boolean; print: boolean; onEdit: () => void; documentMode?: boolean }) {
  const fields: [string, ReactNode][] = [
    [l("Document type", "Tipo documento"), titleFor(record.type,l)], [l("Number", "Numero"), record.number], [l("Date", "Data"), formatDate(record.document_on)],
    [l("Counterparty", "Controparte"), record.counterparty || "—"], [l("State", "Stato"), l("Registered", "Registrato")],
    ...(record.amount != null ? [[l("Recorded amount", "Importo registrato"), [record.amount, record.currency].filter(Boolean).join(" ")] as [string, string]] : []),
    [l("Source", "Origine"), record.source?.label || "—"], ...(record.source?.quantity != null ? [[l("Source quantity", "Quantità origine"), String(record.source.quantity)] as [string, string]] : []), [l("Reference / notes", "Riferimento / note"), record.notes || "—"]
  ];
  if(record.details){
    const c=record.details.company, p=record.details.party, pay=record.details.payment;
    if(c)fields.push([l("Company name","Azienda"),c.name],[l("Company address","Indirizzo azienda"),c.address||"-"],[l("Company VAT / fiscal code","Partita IVA / codice fiscale azienda"),[c.vat_number,c.fiscal_code].filter(Boolean).join(" / ")||"-"]);
    if(p)fields.push([l("Counterparty identity","Dati controparte"),p.name],[l("Counterparty address","Indirizzo controparte"),p.address||"-"],[l("Counterparty VAT / fiscal code","Partita IVA / codice fiscale controparte"),[p.vat_number,p.fiscal_code].filter(Boolean).join(" / ")||"-"]);
    if(pay)fields.push([l("Payment method","Metodo pagamento"),pay.method||"-"],[l("Payment terms","Condizioni pagamento"),pay.terms||"-"],[l("Due date","Scadenza"),pay.due_on?formatDate(pay.due_on):"-"],...(pay.paid_on?[[l("Paid on","Pagato il"),formatDate(pay.paid_on)] as [string,string]]:[]));
    if(record.details.totals) fields.push([l("Net / VAT / gross","Netto / IVA / lordo"),[record.details.totals.net,record.details.totals.vat,record.details.totals.gross].join(" / ")+" "+record.currency]);
  }
  if (record.template) fields.push([l("Template", "Modello"), textOf(record.template,l) + " · v" + record.template.version]);
  record.template?.fields?.forEach(f => { const value = record.template_values?.[f.key]; fields.push([textOf(f,l), value === undefined || value === "" ? "—" : typeof value === "boolean" ? value ? l("Yes","Sì") : l("No","No") : String(value)]); });
  return <Panel title={l("Selected document", "Documento selezionato")}>
    <div className="bd-print"><dl className="fa-summary">{fields.map(([n,v]) => <div key={n + String(v)}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>{record.details?.lines&&<ReadOnlyLines lines={record.details.lines} l={l} currency={record.currency}/>}</div>
    <div className="bd-actions bd-detail-actions">{write && <button type="button" className="fa-command" onClick={onEdit}>{documentMode?l("Edit Document","Modifica documento"):l("Edit registration", "Modifica registrazione")}</button>}
      <SourceLink source={record.source} l={l} />
      {record.attachment && <SessionFileLink className="fa-command bd-link" href={"/api/v1/private-files/" + record.attachment.id} fileName={record.attachment.original_name}>{l("Download attachment", "Scarica allegato")}</SessionFileLink>}
      {print && <button type="button" className="fa-command" onClick={() => window.print()}>{l("Print register copy", "Stampa copia registro")}</button>}
    </div><p className="fa-message">{l("Register metadata only; see the linked operation for the original transaction.", "Solo metadati del registro; consultare l’operazione collegata per la transazione originale.")}</p>
  </Panel>;
}
function Register({ initialType, documentId, l, has, newDocument, documentMode }: { initialType: string; documentId?: number | null; l: Localize; has: (p: string) => boolean; newDocument?: boolean; documentMode?: boolean }) {
  const { formatDate } = useTranslation();
  const [type, setType] = useState(initialType);
  const [filter, setFilter] = useState({q:"", from:"", to:"", template_id:""});
  const [applied, setApplied] = useState(filter);
  const [page, setPage] = useState(1);
  const [selectedId, setSelected] = useState<number|null>(documentId ?? null);
  const [editor, setEditor] = useState<"new"|"edit"|null>(null);
  const allowed = has("accounting.read") && has("financial.accounting") && (!fiscalTypes.includes(type) || has("fiscal.read"));
  const write = has("accounting.write") && (!fiscalTypes.includes(type) || has("fiscal.write"));
  const list = useApiResource<Page<Record>>(allowed ? base + "?" + qp({type, page, ...applied}) : null);
  const rows = list.data?.data ?? [];
  const currentId = selectedId ?? rows[0]?.id ?? null;
  const detail = useApiResource<{data: Record}>(allowed && currentId ? base + "/" + currentId : null);
  const current = detail.data?.data?.type === type ? detail.data.data : undefined;
  const templates = useApiResource<{data: Template[]}>(allowed && type === "internal_document" ? templateBase : null);
  useEffect(() => { if (documentId) setSelected(documentId); }, [documentId]);
  useEffect(()=>{if(newDocument&&write)setEditor("new");},[newDocument,write]);
  const switchType = (value: string) => { setType(value); setSelected(null); setEditor(null); setPage(1); setFilter({q:"",from:"",to:"",template_id:""}); setApplied({q:"",from:"",to:"",template_id:""}); };
  const search = (e: FormEvent) => { e.preventDefault(); setApplied(filter); setPage(1); setSelected(null); };
  const saved = (id: number) => { setEditor(null); setSelected(id); list.reload(); detail.reload(); };
  if (!allowed) return <p className="fa-message" role="alert">{l("You do not have access to this document register.", "Non si dispone dell’accesso a questo registro.")}</p>;
  return <div className="fa-grid bd-grid"><div className="fa-left">
    <Panel title={l("Document search", "Ricerca documenti")}>
      <form className="bd-filters" onSubmit={search}>
        {initialType === "internal_document" && <Field label={l("Document type", "Tipo documento")}><select value={type} disabled={!!editor} onChange={e => switchType(e.target.value)}>{["internal_document","supplier_return","location_transfer","internal_movement"].map(s => <option key={s} value={s}>{titleFor(s,l)}</option>)}</select></Field>}
        <Field label={l("Number or counterparty", "Numero o controparte")}><input value={filter.q} onChange={e => setFilter(f => ({...f,q:e.target.value}))}/></Field>
        <Field label={l("From date", "Da data")}><input type="date" value={filter.from} onChange={e => setFilter(f => ({...f,from:e.target.value}))}/></Field>
        <Field label={l("To date", "A data")}><input type="date" min={filter.from || undefined} value={filter.to} onChange={e => setFilter(f => ({...f,to:e.target.value}))}/></Field>
        {type === "internal_document" && <Field label={l("Template", "Modello")}><select value={filter.template_id} onChange={e => setFilter(f => ({...f,template_id:e.target.value}))}><option value="">{l("All templates", "Tutti i modelli")}</option>{templates.data?.data.map(t => <option key={t.id} value={t.id}>{textOf(t,l)}</option>)}</select></Field>}
        <button className="fa-command" type="submit" disabled={!!editor}>{l("Search", "Cerca")}</button>
        <button className="fa-command" type="button" disabled={!!editor} onClick={() => {const empty = {q:"",from:"",to:"",template_id:""}; setFilter(empty); setApplied(empty); setSelected(null); setPage(1);}}>{l("Reset", "Azzera")}</button>
      </form><Status resource={templates} l={l}/>
    </Panel>
    <Panel title={titleFor(type,l) + " · " + l("Register", "Registro")}>
      <div className="bd-actions">{write && <button className="fa-command fa-primary" type="button" disabled={!!editor} onClick={() => setEditor("new")}>{documentMode?l("New Document","Nuovo documento"):l("New / register", "Nuovo / registra")}</button>}{current && <SourceLink source={current.source} l={l}/>}</div>
      <div className="fa-table-scroll" tabIndex={0}><table aria-label={l("Document register", "Registro documenti")}><thead><tr>
        {type === "internal_document" && <th>{l("Template","Modello")}</th>}<th>{l("Document","Documento")}</th><th>{l("Date","Data")}</th><th>{salesTypes.includes(type) ? l("Customer / company","Cliente / azienda") : l("Destination","Destinazione")}</th><th>{l("Source","Origine")}</th>{salesTypes.includes(type) && <th>{l("Amount","Importo")}</th>}{!salesTypes.includes(type) && type !== "internal_document" && <th>{l("Quantity","Quantità")}</th>}<th>{l("State","Stato")}</th>
      </tr></thead><tbody>{rows.map(r => <tr key={r.id} data-selected={currentId === r.id}>
        {type === "internal_document" && <td>{r.template ? textOf(r.template,l) : l("Generic","Generico")}</td>}
        <td><button className="fa-record" type="button" disabled={!!editor} aria-pressed={currentId === r.id} onClick={() => setSelected(r.id)}>{r.number}</button></td><td>{formatDate(r.document_on)}</td><td>{r.counterparty || "—"}</td><td>{r.source?.label || "—"}</td>{salesTypes.includes(type) && <td className="fa-money">{r.amount != null ? [r.amount,r.currency].filter(Boolean).join(" ") : "—"}</td>}{!salesTypes.includes(type) && type !== "internal_document" && <td>{r.source?.quantity ?? "—"}</td>}<td>{l("Registered","Registrato")}</td>
      </tr>)}</tbody></table></div><Status resource={list} l={l} empty={!rows.length}/><Pagination page={page} last={list.data?.last_page ?? 1} setPage={p => { if (!editor) {setPage(p);setSelected(null);} }} l={l}/>
    </Panel>
  </div>
  {editor && write ? <DocumentEditor key={editor + "-" + (editor === "edit" ? current?.id : type)} type={type} record={editor === "edit" ? current : undefined} onClose={() => setEditor(null)} onSaved={saved} l={l} has={has} documentMode={documentMode}/>
  : current ? <Details record={current} l={l} formatDate={formatDate} write={write} print={has("accounting.export")} onEdit={() => setEditor("edit")} documentMode={documentMode}/>
  : <Panel title={l("Selected document", "Documento selezionato")}><Status resource={detail} l={l}/><p className="fa-message">{l("Select a record to view its document details.", "Selezionare una registrazione per visualizzare i dettagli.")}</p></Panel>}
  </div>;
}
export default function BusinessDocumentRegister({ type, documentId, templates, newDocument, documentMode }: { type: string; documentId?: number | null; templates?: boolean; newDocument?: boolean; documentMode?: boolean }) {
  const { user } = useSession();
  const { language } = useTranslation();
  const l: Localize = (en, it) => language === "it" ? it : en;
  const has = (p: string) => user?.permissions.includes(p) === true;
  if (!has("accounting.read") || !has("financial.accounting")) return <p role="alert" className="fa-message">{l("You do not have access to this register.", "Non si dispone dell’accesso a questo registro.")}</p>;
  return <section className="bd-register">{templates ? <TemplatesRegister l={l} write={has("accounting.write") && has("shop.update")}/> : <Register key={type} initialType={type} documentId={documentId} l={l} has={has} newDocument={newDocument} documentMode={documentMode}/>}</section>;
}



