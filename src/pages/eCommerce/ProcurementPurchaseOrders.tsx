import { shopCalendarToday } from "@/lib/shop-calendar-date";
import { CrmLoading } from "@/components/ui/crm-loading";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { matchReceiptScan } from "./warehouse-receipt";
import { ReceiveDocument, type ReceiptFile } from "./WarehouseReceiptDocument";
import { InventoryActions } from "./InventoryOperationsFrame";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { toast } from "sonner";
import type { Page } from "../../../../contracts/customers";
import type { Product } from "../../../../contracts/commerce";
import { money, pageUrl, status, type Batch, type Location, type Line, type PurchaseItem, type PurchaseOrder, type Supplier } from "./procurement-workbench-shared";
import "./procurement-purchase-orders.css";
import "./procurement-dialog.css";

const states = ["draft", "ordered", "partially_received", "received", "cancelled"];
const emptyLine: Line = { product_id: 0, quantity: 1, unit_cost: "", description: "", vat_basis_points: null };
type Receipt = { quantity: number; lot_number: string; expires_on: string };
type OrderDetail = PurchaseOrder & { invoice_due_on?: string | null };
const remaining = (line: PurchaseItem) => Math.max(0, line.ordered_quantity - line.received_quantity);
const returnable = (batch: Batch, line: PurchaseItem) => Math.max(0, Math.min(batch.quantity_on_hand, line.received_quantity - line.returned_quantity));
const date = (value?: string | null) => value?.slice(0, 10) ?? "";
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="po-field"><span>{label}</span>{children}</label>;
}
function Grid({ label, headers, children }: { label: string; headers: string[]; children: ReactNode }) {
  return <div className="po-grid"><table aria-label={label}><thead><tr>{headers.map((h, i) => <th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="po-section"><h2 className="crm-home-band">{title}</h2><div>{children}</div></section>;
}


export default function PurchaseOrders({ documentMode = false }: { documentMode?: boolean } = {}) {
  const { t, language, translateError } = useTranslation();
  const { user } = useSession();
  const l = (en: string, it: string) => language === "it" ? it : en;
  const k = (key: string) => t("inventoryOps." + key);
  const has = (permission: string) => Boolean(user?.permissions.includes(permission));
  const canWrite = has("procurement.write");
  const hasAction = (action: string) => !user?.role?.startsWith("operator_") || has(action);
  const canCost = has("financial.cost");
  const canAccounting = has("financial.accounting");
  const canStock = canWrite && has("stock.write");
  const canCreate = canWrite && hasAction("procurement.create") && canCost && has("suppliers.read") && has("stock.read") && has("products.read");
  const [page, setPage] = useState(1);
  const [supplierFilter, setSupplierFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("receiptOrder");
  const orderLink = params.get("order");
  const newDocument = params.get("newDocument") === "1";
  const editDocument = params.get("editDocument") === "1";
  const docMode=documentMode || newDocument || editDocument || params.get("documentMode")==="1";
  const warehouseReceive = params.get("warehouseReceive") === "1" && canStock && hasAction("procurement.receive");
  const [id, setId] = useState<number | null>(null);
  const allowedStates = warehouseReceive ? ["ordered", "partially_received"] : states;
  const effectiveStatus = allowedStates.includes(statusFilter) ? statusFilter : "";
  const query = new URLSearchParams({ page: String(page), ...(supplierFilter && { supplier_id: supplierFilter }), ...(effectiveStatus && { status: effectiveStatus }), ...(warehouseReceive && { receivable: "1" }) });
  const list = useApiResource<Page<PurchaseOrder>>("/purchase-orders?" + query);
  const suppliers = useApiResource<Page<Supplier>>(has("suppliers.read") ? pageUrl("/suppliers", { active: "1" }) : null);
  const selectedId = newDocument ? null : (orderLink && /^\d+$/.test(orderLink) && Number.isSafeInteger(Number(orderLink)) && Number(orderLink)>0 ? Number(orderLink) : id ?? (canStock && hasAction("procurement.receive") && linkedId && /^\d+$/.test(linkedId) ? Number(linkedId) : null));
  const clearDocumentLink = (all=false) => setParams(current => {
    const next = new URLSearchParams(current);
    next.delete("newDocument"); next.delete("editDocument");
    if(all){next.delete("receiptOrder");next.delete("order");}
    return next;
  }, { replace: true });
  const indexActions = <>{canCreate && !warehouseReceive && <PurchaseOrderDraft suppliers={suppliers.data?.data ?? []} supplierError={suppliers.error} initialOpen={newDocument} documentMode={docMode} onClosed={()=>{if(newDocument)clearDocumentLink();}} onSaved={newId=>{setId(newId);clearDocumentLink(true);list.reload();}} />}<button type="button" disabled={list.loading} onClick={list.reload}>{t("common.refresh")}</button></>;
  if (selectedId !== null) return <PurchaseOrderDetail key={selectedId} id={selectedId} canWrite={canWrite} canStock={canStock} canCost={canCost} canAccounting={canAccounting} reviewedMode={warehouseReceive} receiveInDialog={warehouseReceive || (id === null && linkedId !== null)} documentMode={docMode} editDocument={editDocument} onCloseEditor={()=>clearDocumentLink()} suppliers={suppliers.data?.data ?? []} supplierError={suppliers.error} onBack={() => {setId(null);clearDocumentLink(true);list.reload();}} onChange={list.reload} />;
  const supplierOptions = [...new Map([...(suppliers.data?.data ?? []), ...(list.data?.data ?? []).map(po => po.supplier)].map(s => [s.id, s])).values()];
  return <div className="purchase-order-desk">
    {docMode && !documentMode && <Link className="crm-inventory-command" to="/documents?view=business&type=purchase_order">{l("Back to Documents","Torna ai documenti")}</Link>}
    {warehouseReceive && <p role="status">{l("Select an outstanding purchase order to review and receive stock.", "Seleziona un ordine di acquisto in sospeso per verificare e ricevere le scorte.")}</p>}
    <div className="po-fields">
      <Field label={k("supplier")}><select value={supplierFilter} onChange={e=>{setSupplierFilter(e.target.value);setPage(1);}}><option value="">{l("All suppliers","Tutti i fornitori")}</option>{supplierOptions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label={k("status")}><select value={effectiveStatus} onChange={e=>{setStatusFilter(e.target.value);setPage(1);}}><option value="">{l("All statuses","Tutti gli stati")}</option>{allowedStates.map(s=><option key={s} value={s}>{status(t,s)}</option>)}</select></Field>
      <Field label={l("Page","Pagina")}><output>{page} / {list.data?.last_page ?? 1}</output></Field>
    </div>
    {list.error && <p role="alert">{translateError(list.error)}</p>}
    {list.loading && <CrmLoading label={t("common.loading")} />}
    <Grid label={k("purchaseOrders")} headers={[k("order"),k("supplier"),k("location"),k("expected"),k("status"),...(canAccounting ? [k("invoice")] : [])]}>
      {list.data?.data.map(order=><tr key={order.id}><th scope="row"><button type="button" onClick={()=>{setId(order.id);}}>{order.number}</button></th><td>{order.supplier.name}</td><td>{order.location.name}</td><td>{date(order.expected_on) || t("common.dash")}</td><td>{status(t,order.status)}</td>{canAccounting && <td>{status(t,"invoice_"+order.invoice_status)}</td>}</tr>)}
      {!list.loading && !list.data?.data.length && <tr><td colSpan={canAccounting ? 6 : 5}>{l("No matching purchase orders.","Nessun ordine di acquisto corrispondente.")}</td></tr>}
    </Grid>
    <div className="po-buttons">
      <button type="button" disabled={page<=1 || list.loading} onClick={()=>setPage(page-1)}>{l("Previous","Indietro")}</button>
      <button type="button" disabled={page>=(list.data?.last_page ?? 1) || list.loading} onClick={()=>setPage(page+1)}>{l("Next","Avanti")}</button>
    </div>
    <Actions>{indexActions}</Actions>
  </div>;
}
function Actions({ children }: { children: ReactNode }) {
  const body = <div className="po-buttons po-actions">{children}</div>;
  return <InventoryActions>{body}</InventoryActions>;
}

type DraftLine = Line & { name?: string; currency?: string; decimals?: number };

const decimalAmount = (minor:number, digits:number) => (minor/10**digits).toFixed(digits);
const paymentMethods = [["","—"],["bank_transfer","Bank transfer"],["cash","Cash"],["card","Card"],["cheque","Cheque"],["direct_debit","Direct debit"],["rid_sdd","RID / SDD"],["riba","Ri.Ba. / Bank collection"],["cash_on_delivery","Cash on delivery"],["other","Other"]] as const;
function PurchaseOrderDraft({ suppliers, supplierError, onSaved, initialOpen=false, documentMode=false, order, onClosed, disabled=false }: {
  suppliers: Supplier[]; supplierError: string; onSaved: (id: number, version: number) => void;
  initialOpen?: boolean; documentMode?: boolean; order?: OrderDetail; onClosed?:()=>void; disabled?:boolean;
}) {
  const { t, translateError, language } = useTranslation();
  const { user }=useSession();
  const k = (key: string) => t("inventoryOps." + key);
  const l = (en: string, it: string) => language === "it" ? it : en;
  const canAccounting=!!user?.permissions.includes("financial.accounting");
  const [open, setOpen] = useState(initialOpen);
  useEffect(()=>{if(initialOpen&&!disabled)setOpen(true);},[initialOpen,disabled]);
  const locations = useApiResource<{data:Location[]}>(open ? "/stock-locations" : null);
  const [productSearch,setProductSearch]=useState("");
  const products = useApiResource<Page<Product>>(open ? pageUrl("/products",{per_page:"100",...(productSearch.trim()?{search:productSearch.trim()}: {})}) : null);
  const selectableProducts=products.data?.data.filter(p=>p.status==="draft"||p.status==="active")??[];
  const existingLines=():DraftLine[]=>order?.items.map(x=>({product_id:x.product_id,quantity:x.ordered_quantity,unit_cost:decimalAmount(x.unit_cost_minor??0,x.price_decimals),description:x.description??x.product_name,vat_basis_points:x.vat_basis_points??null,name:x.product_name,currency:x.currency??x.product?.currency,decimals:x.price_decimals}))??[];
  const [draft, setDraft] = useState<DraftLine>(emptyLine);
  const [editLine,setEditLine]=useState<number|null>(null);
  const [lines, setLines] = useState<DraftLine[]>(existingLines);
  const [supplier, setSupplier] = useState(order?String(order.supplier_id):"");
  const [location, setLocation] = useState(order?String(order.location_id):"");
  const [expected, setExpected] = useState(date(order?.expected_on));
  const [documentOn,setDocumentOn]=useState(date(order?.document_on)||shopCalendarToday(user?.shop?.timezone));
  const [notes,setNotes]=useState(order?.notes??"");
  const [companyVat,setCompanyVat]=useState(order?.company_snapshot?.vat_number??"");
  const [companyTax,setCompanyTax]=useState(order?.company_snapshot?.tax_code??"");
  const [method,setMethod]=useState(order?.payment_method??"");
  const [terms,setTerms]=useState(order?.payment_terms??"");
  const [due,setDue]=useState(date(order?.payment_due_on));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const request = useRef<{ fingerprint:string; key:string } | null>(null);
  const [error, setError] = useState("");
  const currency=user?.shop?.currency??"EUR";
  const decimals=new Intl.NumberFormat(language,{style:"currency",currency}).resolvedOptions().maximumFractionDigits??2;
  const quantityValid=Number.isInteger(draft.quantity) && draft.quantity>=1 && draft.quantity<=1000000;
  const moneyPattern=new RegExp("^\\d{1,10}"+(decimals?"(?:\\.\\d{1,"+decimals+"})?":"")+"$");
  const maxAmount=9000000000000n;
  function lineAmounts(line:DraftLine) {
    if(!moneyPattern.test(line.unit_cost)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>1000000)return null;
    const [whole,fraction=""]=line.unit_cost.split(".");
    const unit=BigInt(whole)*10n**BigInt(decimals)+BigInt(fraction.padEnd(decimals,"0")||"0");
    const net=unit*BigInt(line.quantity);
    if(line.vat_basis_points!=null&&(!Number.isInteger(line.vat_basis_points)||line.vat_basis_points<0||line.vat_basis_points>10000))return null;
    const vat=line.vat_basis_points==null?null:(net*BigInt(line.vat_basis_points)+5000n)/10000n;
    if(net+(vat??0n)>maxAmount)return null;
    return {net,vat};
  }
  const amounts=lines.map(lineAmounts);
  const totalNetBig=amounts.reduce((sum,x)=>sum+(x?.net??0n),0n);
  const totalVatBig=amounts.reduce((sum,x)=>sum+(x?.vat??0n),0n);
  const canAdd = !busy && !!draft.product_id && !!lineAmounts(draft) && quantityValid && (editLine!==null || lines.length<100) && !lines.some((line,i)=>i!==editLine&&line.product_id===draft.product_id);
  const canSave = !busy && !!supplier && !!location && !!documentOn && lines.length>0 && amounts.every(Boolean) && totalNetBig+totalVatBig<=maxAmount && editLine===null && !draft.product_id && (!due||due>=documentOn);
  function changeOpen(next: boolean) {
    if (!next && lock.current) return;
    if (next) {
      setDraft(emptyLine);setEditLine(null);setProductSearch("");setLines(existingLines());setSupplier(order?String(order.supplier_id):"");setLocation(order?String(order.location_id):"");setExpected(date(order?.expected_on));setDocumentOn(date(order?.document_on)||shopCalendarToday(user?.shop?.timezone));setNotes(order?.notes??"");setCompanyVat(order?.company_snapshot?.vat_number??"");setCompanyTax(order?.company_snapshot?.tax_code??"");setMethod(order?.payment_method??"");setTerms(order?.payment_terms??"");setDue(date(order?.payment_due_on));setError("");
      request.current = null;
    } else onClosed?.();
    setOpen(next);
  }
  async function save() {
    if (!canSave || lock.current) return;
    const body={supplier_id:Number(supplier),location_id:Number(location),expected_on:expected||null,document_on:documentOn,notes:notes||null,company_identity:{vat_number:companyVat||null,tax_code:companyTax||null},...(canAccounting?{payment_method:method||null,payment_terms:terms||null,payment_due_on:due||null}:{}),items:lines.map(({product_id,quantity,unit_cost,description,vat_basis_points})=>({product_id,quantity,unit_cost,description:description||null,vat_basis_points:vat_basis_points??null}))};
    const fingerprint=JSON.stringify(body);
    if(request.current?.fingerprint!==fingerprint) request.current={fingerprint,key:crypto.randomUUID()};
    lock.current=true; setBusy(true); setError("");
    try {
      const result=order
        ? await api.request<{data:PurchaseOrder}>("/purchase-orders/"+order.id,{method:"PATCH",body:JSON.stringify({...body,version:order.version})})
        : await api.post<{data:PurchaseOrder}>("/purchase-orders",{...body,creation_key:request.current.key});
      toast.success(order?k("purchaseOrderUpdated"):k("purchaseOrderCreated")); setOpen(false); onSaved(result.data.id,result.data.version);
    } catch(e) { setError(e instanceof Error ? translateError(e.message) : k("purchaseOrderCreateFailed")); }
    finally { lock.current=false; setBusy(false); }
  }
  const company=order?.company_snapshot??user?.shop;
  const supplierOptions=[...new Map([...suppliers,...(order?[order.supplier]:[])].map(x=>[x.id,x])).values()];
  const selectedSupplier=supplierOptions.find(x=>x.id===Number(supplier));
  const supplierIdentity=order?.supplier_id===Number(supplier)&&order?.supplier_snapshot?order.supplier_snapshot:selectedSupplier;
  const totalNet=Number(totalNetBig);
  const ratesKnown=lines.length>0&&amounts.every(x=>x?.vat!=null);
  const totalVat=Number(totalVatBig);
  const title=order?(documentMode?l("Edit Document","Modifica documento"):l("Edit purchase order","Modifica ordine di acquisto")):documentMode?l("New Document","Nuovo documento"):k("newPurchaseOrder");
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><button type="button" disabled={disabled} className="crm-inventory-command">{!order&&<Plus aria-hidden="true" />}{title}</button></DialogTrigger>
    <DialogContent className="crm-procurement-dialog crm-procurement-dialog-wide purchase-order-desk po-document-dialog">
      <DialogHeader><DialogTitle>{title}{documentMode?" / "+k("purchaseOrders"):""}</DialogTitle><DialogDescription>{l("Save a purchase-order draft without updating stock or creating a payable.","Salva una bozza senza aggiornare le scorte o creare un debito.")}</DialogDescription></DialogHeader>
      <div className="crm-procurement-dialog-body">
    {(error || supplierError || locations.error || products.error) && <p role="alert">{error || translateError(supplierError || locations.error || products.error)}</p>}
    <fieldset disabled={busy}>
      <Section title={l("Document identification","Identificazione documento")}>
      <div className="po-fields">
        <Field label={l("Document number","Numero documento")}><output>{order?.number??l("Assigned when saved","Assegnato al salvataggio")}</output></Field>
        <Field label={l("Document date","Data documento")}><input type="date" value={documentOn} onChange={e=>setDocumentOn(e.target.value)}/></Field>
        <Field label={k("supplier")}><select aria-label={k("supplier")} value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">{t("common.dash")}</option>{supplierOptions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label={k("receiveIntoLocation")}><select aria-label={k("receiveIntoLocation")} value={location} onChange={e=>setLocation(e.target.value)}><option value="">{t("common.dash")}</option>{locations.data?.data.filter(loc=>loc.active).map(loc=><option key={loc.id} value={loc.id}>{loc.name} ({loc.code})</option>)}</select></Field>
        <Field label={k("expected")}><input type="date" value={expected} onChange={e=>setExpected(e.target.value)}/></Field>
      </div></Section>
      <Section title={l("Company and supplier details","Dati azienda e fornitore")}><div className="po-fields">
        <Field label={l("Company name","Ragione sociale")}><output>{company?.name??"—"}</output></Field>
        <Field label={l("Company address","Indirizzo azienda")}><output>{[company?.address_line1,company?.address_line2,company?.postal_code,company?.city,company?.country].filter(Boolean).join(", ")||"—"}</output></Field>
        <Field label={l("Company VAT number (if known)","Partita IVA azienda (se nota)")}><input maxLength={32} value={companyVat} onChange={e=>setCompanyVat(e.target.value)}/></Field>
        <Field label={l("Company tax code (if known)","Codice fiscale azienda (se noto)")}><input maxLength={32} value={companyTax} onChange={e=>setCompanyTax(e.target.value)}/></Field>
        <Field label={l("Supplier address","Indirizzo fornitore")}><output>{supplierIdentity?.address??"—"}</output></Field>
        <Field label={l("Supplier VAT / tax code","Partita IVA / codice fiscale fornitore")}><output>{[supplierIdentity?.vat_number,supplierIdentity?.tax_code].filter(Boolean).join(" / ")||"—"}</output></Field>
      </div></Section>
      <Section title={l("Product items","Righe prodotto")}><div className="po-fields">
        <Field label={l("Search products by name or SKU","Cerca prodotti per nome o SKU")}><input type="search" maxLength={150} value={productSearch} onChange={e=>setProductSearch(e.target.value)}/></Field>
        <Field label={k("product")}><select aria-label={k("product")} value={draft.product_id || ""} onChange={e=>{const next=selectableProducts.find(x=>x.id===Number(e.target.value));setDraft({...draft,product_id:Number(e.target.value),name:next?.name,description:next?.name??"",currency:next?.currency,decimals:next?.price_decimals});}}><option value="">{t("common.dash")}</option>{draft.product_id&&!selectableProducts.some(p=>p.id===draft.product_id)&&<option value={draft.product_id}>{draft.name??draft.product_id}</option>}{selectableProducts.map(p=><option key={p.id} value={p.id}>{p.name} · {p.sku}{p.status==="draft"?" ("+l("Draft","Bozza")+")":""}</option>)}</select></Field>
        <Field label={l("Description","Descrizione")}><input maxLength={1000} value={draft.description??""} onChange={e=>setDraft({...draft,description:e.target.value})}/></Field>
        <Field label={k("quantity")}><input type="number" min={1} max={1000000} value={draft.quantity || ""} onChange={e=>setDraft({...draft,quantity:Number(e.target.value)})}/></Field>
        <Field label={k("unitNetCost")}><input value={draft.unit_cost} inputMode="decimal" maxLength={24} onChange={e=>setDraft({...draft,unit_cost:e.target.value})}/></Field>
        <Field label={l("VAT %","IVA %")}><input type="number" min={0} max={100} step=".01" placeholder={l("Not specified","Non specificata")} value={draft.vat_basis_points==null?"":draft.vat_basis_points/100} onChange={e=>setDraft({...draft,vat_basis_points:e.target.value===""?null:Math.round(Number(e.target.value)*100)})}/></Field>
      </div>
      <div className="crm-procurement-inline-actions"><Button type="button" variant="outline" size="sm" disabled={!canAdd || (draft.vat_basis_points!=null&&(draft.vat_basis_points<0||draft.vat_basis_points>10000))} onClick={()=>{setLines(all=>editLine===null?[...all,draft]:all.map((x,i)=>i===editLine?draft:x));setDraft(emptyLine);setEditLine(null);}}>{editLine===null?k("addLine"):l("Save line","Salva riga")}</Button>{draft.product_id!==0&&<Button type="button" size="sm" variant="outline" onClick={()=>{setDraft(emptyLine);setEditLine(null);}}>{l("Clear line","Annulla riga")}</Button>}</div>
      <Grid label={l("Draft items","Righe della bozza")} headers={[k("product"),l("Description","Descrizione"),k("quantity"),k("cost"),l("VAT %","IVA %"),l("Net","Netto"),l("Gross","Lordo"),t("desktop.actions")]}>
        {lines.map((line,i)=>{const a=amounts[i];const net=Number(a?.net??0n),vat=a?.vat==null?null:Number(a.vat);return <tr key={line.product_id}><td>{line.name??products.data?.data.find(p=>p.id===line.product_id)?.name??line.product_id}</td><td>{line.description}</td><td>{line.quantity}</td><td>{line.unit_cost}</td><td>{line.vat_basis_points==null?"—":line.vat_basis_points/100}</td><td>{money(net,decimals,language,currency)}</td><td>{vat===null?"—":money(net+vat,decimals,language,currency)}</td><td><button type="button" disabled={editLine!==null} onClick={()=>{setDraft(line);setEditLine(i);}}>{l("Edit line","Modifica riga")}</button>{" "}<button type="button" disabled={editLine!==null} onClick={()=>setLines(all=>all.filter((_,index)=>i!==index))}>{k("remove")}</button></td></tr>})}
      </Grid>
      <div className="po-fields"><Field label={l("Net total","Totale netto")}><output>{money(totalNet,decimals,language,currency)}</output></Field><Field label={l("VAT total","Totale IVA")}><output>{ratesKnown?money(totalVat,decimals,language,currency):"—"}</output></Field><Field label={l("Gross total","Totale lordo")}><output>{ratesKnown?money(totalNet+totalVat,decimals,language,currency):"—"}</output></Field></div>
      </Section>
      {canAccounting&&<Section title={l("Planned payment terms (not a payable)","Termini di pagamento previsti (non debito)")}><div className="po-fields">
        <Field label={l("Payment method","Metodo di pagamento")}><select aria-label={l("Payment method","Metodo di pagamento")} value={method} onChange={e=>setMethod(e.target.value)}>{paymentMethods.map(([key,label],i)=><option key={key} value={key}>{language==="it"?["—","Bonifico","Contanti","Carta","Assegno","Addebito diretto","RID / SDD","Ri.Ba.","Contrassegno","Altro"][i]:label}</option>)}</select></Field>
        <Field label={l("Payment terms","Termini di pagamento")}><input maxLength={120} value={terms} onChange={e=>setTerms(e.target.value)}/></Field>
        <Field label={l("Planned due date","Scadenza prevista")}><input type="date" min={documentOn} value={due} onChange={e=>setDue(e.target.value)}/></Field>
      </div><p>{l("Actual due dates come from the supplier invoice after receipt.","Le scadenze effettive derivano dalla fattura fornitore dopo la ricezione.")}</p></Section>}
      <Field label={l("Notes","Note")}><textarea maxLength={4000} rows={2} value={notes} onChange={e=>setNotes(e.target.value)}/></Field>
    </fieldset>
    </div>
    <DialogFooter>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>changeOpen(false)}>{k("cancel")}</Button>
      <Button type="button" size="sm" disabled={!canSave} onClick={()=>void save()}>{documentMode?l("Save Document","Salva documento"):order?l("Save purchase order","Salva ordine di acquisto"):k("createDraft")}</Button>
    </DialogFooter>
  </DialogContent></Dialog>;
}
function PurchaseOrderDetail({ id, canWrite, canStock, canCost, canAccounting, reviewedMode, receiveInDialog, documentMode, editDocument, suppliers, supplierError, onCloseEditor, onBack, onChange }: {
  id:number; canWrite:boolean; canStock:boolean; canCost:boolean; canAccounting:boolean; reviewedMode:boolean; receiveInDialog:boolean; documentMode:boolean; editDocument:boolean; suppliers:Supplier[]; supplierError:string; onCloseEditor:()=>void; onBack:()=>void; onChange:()=>void;
}) {
  const { t, translateError, language }=useTranslation();
  const k=(key:string)=>t("inventoryOps."+key);
  const l=(en:string,it:string)=>language==="it"?it:en;
  const { user } = useSession();
  const hasAction = (action: string) => !user?.role?.startsWith("operator_") || user.permissions.includes(action);
  const canReceive = canStock && hasAction("procurement.receive");
  const canEdit = canWrite && canCost && hasAction("procurement.edit") && ["suppliers.read","stock.read","products.read"].every(x=>user?.permissions.includes(x));
  const canReturn = canStock && hasAction("procurement.return");
  const details=useApiResource<{data:OrderDetail}>("/purchase-orders/"+id);
  const po=details.data?.data;
  const [mode,setMode]=useState<"receive"|"batches"|"invoice">("receive");
  const [receipt,setReceipt]=useState<Record<number,Receipt>>({});
  const [receiptDialogOpen, setReceiptDialogOpen] = useState(receiveInDialog);
  const [assisted, setAssisted] = useState(reviewedMode);
  const [receivingMethod, setReceivingMethod] = useState<"manual" | "scan" | "document">("scan");
  const [scan, setScan] = useState("");
  const [scanFeedback, setScanFeedback] = useState<{ text: string; error: boolean }>();
  const [checked, setChecked] = useState(false);
  const receiptToday = shopCalendarToday(user?.shop?.timezone);
  const [ddtEnabled,setDdtEnabled]=useState(false);
  const [ddt,setDdt]=useState({number:"",document_date:receiptToday,received_on:receiptToday,notes:""});
  const validDdt=!ddtEnabled || Boolean(ddt.number.trim() && ddt.document_date && ddt.received_on && ddt.document_date<=ddt.received_on && ddt.received_on<=receiptToday);
  const changeDdt=(patch:Partial<typeof ddt>)=>{setDdt(v=>({...v,...patch}));setChecked(false);};
  const [source, setSource] = useState<ReceiptFile | null>(null);
  const canAttach = Boolean(canCost && hasAction("files.create") && user?.permissions.includes("files.read") && user?.permissions.includes("files.write"));
  const scanInput = useRef<HTMLInputElement>(null);
  const [target,setTarget]=useState<{batchId:number; lineId:number}>();
  const [quantity,setQuantity]=useState(1);
  const [reason,setReason]=useState(t("inventoryOps.supplierReturnReason"));
  const [invoice,setInvoice]=useState<{number:string; due:string}>();
  const [busy,setBusy]=useState(false);
  const [requiredVersion,setRequiredVersion]=useState(0);
  const [error,setError]=useState("");
  const lock=useRef(false);
  const requests=useRef<Record<string,{fingerprint:string;key:string}>>({});
  const blocked=busy || details.loading || Boolean(details.error) || !po || po.version<requiredVersion;
  const receivable=Boolean(canReceive && po && ["ordered","partially_received"].includes(po.status));
  const invoiceable=Boolean(canAccounting && canWrite && hasAction("procurement.verify_invoice") && po && ["partially_received","received"].includes(po.status));
  const batchLine=po?.items.find(line=>line.id===target?.lineId);
  const selectedBatch=batchLine?.batches?.find(batch=>batch.id===target?.batchId);
  const max=selectedBatch && batchLine ? returnable(selectedBatch,batchLine) : 0;
  const currentReceipt=(line:PurchaseItem):Receipt=>receipt[line.id] ?? {quantity:assisted ? 0 : remaining(line),lot_number:"",expires_on:""};
  const setLine=(line:PurchaseItem,patch:Partial<Receipt>) => {
    setChecked(false);
    setReceipt(all=>({...all,[line.id]:{...currentReceipt(line),...patch}}));
  };
  const setReceiptSource = useCallback((file: ReceiptFile | null) => { setSource(file); setChecked(false); }, []);
  function stageScan() {
    if (!po || blocked || !assisted) return;
    const match = matchReceiptScan(scan, po.items);
    if (match.kind !== "matched") {
      const msg = {
        invalid: l("Enter a valid barcode or SKU.", "Inserisci un codice a barre o SKU valido."),
        unknown: l("No matching item on this order. Verify and enter its quantity manually.", "Nessuna corrispondenza nell’ordine. Verifica e inserisci la quantità manualmente."),
        ambiguous: l("This code matches multiple items. Choose the correct row manually.", "Questo codice corrisponde a più articoli. Scegli la riga corretta manualmente."),
        complete: l("This item has already been fully received.", "Questo articolo è già stato ricevuto interamente."),
      };
      setScanFeedback({ text: msg[match.kind], error: true });
      return;
    }
    const item = po.items.find(line => line.id === match.id)!;
    const qty = currentReceipt(item).quantity;
    if (!Number.isInteger(qty) || qty < 0 || qty >= remaining(item)) {
      setScanFeedback({ text: l("Check the quantity: another scan would exceed the outstanding amount.", "Controlla la quantità: un’altra scansione supererebbe il residuo."), error: true });
    } else {
      setLine(item, { quantity: qty + 1 });
      setScanFeedback({ text: item.product_name + " · " + l("Draft quantity: ", "Quantità in bozza: ") + (qty + 1), error: false });
      setScan("");
    }
    scanInput.current?.focus();
  }
  const validReceipt=Boolean(po && po.items.some(line=>currentReceipt(line).quantity>0) && po.items.every(line=> {
    const qty=currentReceipt(line).quantity; return Number.isInteger(qty) && qty>=0 && qty<=remaining(line);
  }));
  const documentCleared = receivingMethod !== "document" || (source?.scan_status === "clean" && !source.archived_at);
  const reviewed = validDdt && (!assisted || (checked && documentCleared));
  async function mutate(path:string, payload:object, message:string, idempotent=false, done?:()=>void) {
    if (blocked || !po || lock.current) return;
    const body={version:po.version,...payload};
    if (idempotent) {
      const fingerprint=JSON.stringify(body);
      if(requests.current[path]?.fingerprint!==fingerprint) requests.current[path]={fingerprint,key:crypto.randomUUID()};
      Object.assign(body,{creation_key:requests.current[path].key});
    }
    lock.current=true;setBusy(true);setError("");
    try {
      const result=await api.post<{data:OrderDetail}>("/purchase-orders/"+id+"/"+path,body);
      setRequiredVersion(result.data.version);
      delete requests.current[path];
      done?.();toast.success(message);details.reload();onChange();
    } catch(e) {setError(e instanceof Error ? translateError(e.message) : k("actionFailed"));}
    finally {lock.current=false;setBusy(false);}
  }
  const invoiceValues=invoice ?? {number:po?.invoice_number ?? "",due:date(po?.invoice_due_on)};
  const showReceiptDialog = receivable && receiptDialogOpen;
  function receiveEntered(inDialog = false) {
    if (!receivable || !po || !validReceipt || !reviewed) return;
    void mutate("receive",{items:po.items.map(line=>({id:line.id,...currentReceipt(line),expires_on:currentReceipt(line).expires_on || null})).filter(x=>x.quantity>0), ...(source && { source_document_id: source.id }), ...(ddtEnabled ? {ddt:{...ddt,number:ddt.number.trim(),notes:ddt.notes.trim() || null}} : {})},k("goodsReceived"),true,()=>{
      setReceipt({}); setSource(null); setChecked(false); setScanFeedback(undefined); setScan(""); setDdtEnabled(false); setDdt({number:"",document_date:receiptToday,received_on:receiptToday,notes:""});
      if (inDialog) setReceiptDialogOpen(false);
    });
  }
  const assistedTools = assisted && <div className="po-receiving-method">
    <Field label={l("Receive by", "Ricevi tramite")}>
      <select value={receivingMethod} disabled={blocked} onChange={event => {
        setReceivingMethod(event.target.value as typeof receivingMethod); setScanFeedback(undefined);
        if (event.target.value !== "document") setReceiptSource(null);
      }}>
        <option value="scan">{l("Barcode scanner", "Lettore di codici a barre")}</option>
        <option value="manual">{l("Manual verification", "Verifica manuale")}</option>
        {canAttach && <option value="document">{l("Supplier invoice or delivery note", "Fattura o documento di trasporto")}</option>}
      </select>
    </Field>
    {receivingMethod === "scan" && <>
      <div className="po-buttons">
        <Field label={l("Scan barcode or enter SKU", "Scansiona il codice a barre o inserisci lo SKU")}>
          <input ref={scanInput} maxLength={100} autoComplete="off" spellCheck={false} value={scan} disabled={blocked} onChange={event => { setScan(event.target.value); setScanFeedback(undefined); }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); if (!event.repeat) stageScan(); } }} />
        </Field>
        <button type="button" disabled={blocked || !scan.trim()} onClick={stageScan}>{l("Stage item", "Aggiungi alla bozza")}</button>
      </div>
      {scanFeedback && <p role={scanFeedback.error ? "alert" : "status"}>{scanFeedback.text}</p>}
    </>}
    {receivingMethod === "document" && canAttach && po && <ReceiveDocument order={po.number} busy={blocked} canRetry={hasAction("files.edit")} file={source} setFile={setReceiptSource} />}
    <p>{l("Review the matched product, actual quantity, lot and expiry. Unreceived rows stay at zero. Stock changes only when you confirm the receipt.", "Verifica prodotto, quantità effettiva, lotto e scadenza. Le righe non ricevute restano a zero. Le scorte cambiano solo alla conferma della ricezione.")}</p>
  </div>;
  const approval = assisted && <label className="po-receiving-approval"><input type="checkbox" disabled={blocked || !validReceipt || !documentCleared} checked={checked} onChange={event => setChecked(event.target.checked)} />{l("I verified these products and quantities.", "Ho verificato questi prodotti e quantità.")}</label>;
  const ddtFields = <div className="po-receiving-method"><label className="po-receiving-approval"><input type="checkbox" checked={ddtEnabled} disabled={blocked} onChange={e=>{setDdtEnabled(e.target.checked);setChecked(false);}}/>{l("Register supplier DDT with this receipt","Registra DDT fornitore con questa ricezione")}</label>{ddtEnabled && <div className="po-fields">
    <Field label={l("DDT number","Numero DDT")}><input value={ddt.number} maxLength={100} onChange={e=>changeDdt({number:e.target.value})}/></Field>
    <Field label={l("DDT date","Data DDT")}><input type="date" max={receiptToday} value={ddt.document_date} onChange={e=>changeDdt({document_date:e.target.value})}/></Field>
    <Field label={l("Received on","Ricevuto il")}><input type="date" min={ddt.document_date} max={receiptToday} value={ddt.received_on} onChange={e=>changeDdt({received_on:e.target.value})}/></Field>
    <Field label={l("DDT notes","Note DDT")}><input value={ddt.notes} maxLength={1000} onChange={e=>changeDdt({notes:e.target.value})}/></Field>
  </div>}</div>;
  const receiptFields = po?.items.filter(line=>remaining(line)>0).map(line=><fieldset disabled={blocked} className="po-fields" key={line.id}>
    <Field label={k("product")}><output>{line.product_name}</output></Field>
    <Field label={k("receiveQuantity")}><input aria-label={k("receiveQuantity")+" · "+line.product_name} type="number" min={0} max={remaining(line)} value={currentReceipt(line).quantity} onChange={e=>setLine(line,{quantity:Number(e.target.value)})}/></Field>
    <Field label={k("batchLot")}><input aria-label={k("batchLot")+" · "+line.product_name} maxLength={100} value={currentReceipt(line).lot_number} onChange={e=>setLine(line,{lot_number:e.target.value})}/></Field>
    <Field label={k("expiry")}><input aria-label={k("expiry")+" · "+line.product_name} type="date" value={currentReceipt(line).expires_on} onChange={e=>setLine(line,{expires_on:e.target.value})}/></Field>
    <Field label={k("receiveIntoLocation")}><output>{po.location.name}</output></Field>
  </fieldset>);
  return <div className="purchase-order-desk">
    {documentMode && <Link className="crm-inventory-command" to="/documents?view=business&type=purchase_order">{l("Back to Documents","Torna ai documenti")}</Link>}
    <Actions>
      {canEdit && po?.status==="draft" && <PurchaseOrderDraft key={po.version} order={po} disabled={blocked} suppliers={suppliers} supplierError={supplierError} initialOpen={editDocument} documentMode={documentMode} onClosed={onCloseEditor} onSaved={(_,version)=>{setRequiredVersion(version);onCloseEditor();details.reload();onChange();}}/>}
      {canWrite && hasAction("procurement.edit") && po?.status==="draft" && <button type="button" disabled={blocked} onClick={()=>void mutate("transition",{action:"order"},k("purchaseOrderUpdated"))}>{l("Mark ordered","Segna come ordinato")}</button>}
      {canWrite && hasAction("procurement.archive") && po && ["draft","ordered"].includes(po.status) && <button type="button" disabled={blocked} onClick={()=>void mutate("transition",{action:"cancel"},k("purchaseOrderUpdated"))}>{k("cancel")}</button>}
      {receivable && mode==="receive" && !showReceiptDialog && <button type="button" disabled={blocked} onClick={()=>{setReceipt({});setReceiptSource(null);setReceivingMethod("scan");setAssisted(true);setReceiptDialogOpen(true);}}>{l("Scan or match a receipt","Scansiona o abbina una ricezione")}</button>}
      {receivable && mode==="receive" && !showReceiptDialog && !reviewedMode && <button type="button" aria-label={k("receiveOutstanding")} disabled={blocked || !validReceipt || !reviewed} onClick={()=>receiveEntered()}>{k("receive")}</button>}
      {canReturn && mode==="batches" && selectedBatch && <button type="button" disabled={blocked || !Number.isInteger(quantity) || quantity<1 || quantity>max || reason.trim().length<3} onClick={()=>void mutate("return",{reason:reason.trim(),items:[{id:batchLine!.id,batch_id:selectedBatch.id,quantity}]},k("supplierReturnRecorded"),true,()=>setTarget(undefined))}>{l("Record supplier return","Registra reso al fornitore")}</button>}
      {invoiceable && mode==="invoice" && <button type="button" disabled={blocked || !invoiceValues.number.trim()} onClick={()=>void mutate("transition",{action:"verify_invoice",invoice_number:invoiceValues.number.trim(),invoice_due_on:invoiceValues.due || null},k("purchaseOrderUpdated"),false,()=>setInvoice(undefined))}>{k("verifyInvoice")}</button>}
      <button type="button" disabled={busy || details.loading} onClick={()=>{setError("");details.reload();}}>{t("common.refresh")}</button>
      <button type="button" disabled={busy} onClick={onBack}>{l("Back to orders","Torna agli ordini")}</button>
    </Actions>
    {!showReceiptDialog && (error || details.error) && <p role="alert">{error || translateError(details.error)}</p>}
    {details.loading && <CrmLoading label={k("loadingPurchaseOrder")} />}
    {!po ? null : <>
      <div className="po-fields"><Field label={k("order")}><output>{po.number}</output></Field><Field label={k("supplier")}><output>{po.supplier.name}</output></Field><Field label={k("location")}><output>{po.location.name}</output></Field><Field label={k("status")}><output>{status(t,po.status)}</output></Field>{canAccounting && <Field label={k("invoice")}><output>{status(t,"invoice_"+po.invoice_status)}</output></Field>}</div>
      {po.document_on&&<Section title={l("Purchase-order document details","Dettagli documento ordine")}>
        <div className="po-fields"><Field label={l("Document date","Data documento")}><output>{date(po.document_on)}</output></Field><Field label={l("Company","Azienda")}><output>{po.company_snapshot?.name??"—"}</output></Field><Field label={l("Company address","Indirizzo azienda")}><output>{[po.company_snapshot?.address_line1,po.company_snapshot?.address_line2,po.company_snapshot?.postal_code,po.company_snapshot?.city,po.company_snapshot?.country].filter(Boolean).join(", ")||"—"}</output></Field><Field label={l("Company VAT / tax code","Partita IVA / codice fiscale azienda")}><output>{[po.company_snapshot?.vat_number,po.company_snapshot?.tax_code].filter(Boolean).join(" / ")||"—"}</output></Field><Field label={l("Supplier details","Dati fornitore")}><output>{[po.supplier_snapshot?.name,po.supplier_snapshot?.address,po.supplier_snapshot?.vat_number,po.supplier_snapshot?.tax_code].filter(Boolean).join(" · ")||"—"}</output></Field>
        {canAccounting&&<><Field label={l("Planned payment method","Metodo previsto")}><output>{po.payment_method??"—"}</output></Field><Field label={l("Planned payment terms","Termini previsti")}><output>{po.payment_terms??"—"}</output></Field><Field label={l("Planned due date","Scadenza prevista")}><output>{date(po.payment_due_on)||"—"}</output></Field></>}
        {canCost&&[["Net total","Totale netto",po.net_minor],["VAT total","Totale IVA",po.vat_minor],["Gross total","Totale lordo",po.gross_minor]].map(([en,it,value])=><Field key={String(en)} label={l(String(en),String(it))}><output>{typeof value==="number"?money(value,po.document_price_decimals??2,language,po.document_currency??"EUR"):"—"}</output></Field>)}
        <Field label={l("Notes","Note")}><output>{po.notes??"—"}</output></Field></div>
      </Section>}
      <nav className="po-buttons po-tabs" aria-label={k("purchaseOrders")}>
        <button type="button" disabled={busy} aria-pressed={mode==="receive"} onClick={()=>setMode("receive")}>{l("Receipt and traceability","Ricezione e tracciabilità")}</button>
        <button type="button" disabled={busy} aria-pressed={mode==="batches"} onClick={()=>setMode("batches")}>{l("Batches and returns","Lotti e resi")}</button>
        {canAccounting && <button type="button" disabled={busy} aria-pressed={mode==="invoice"} onClick={()=>setMode("invoice")}>{k("invoice")}</button>}
      </nav>
      {mode==="receive" && <Section title={l("Receipt and traceability","Ricezione e tracciabilità")}>
        <p>{k("purchaseOrderReceiptDescription")}</p>
        <Grid label={l("Purchase order items","Righe ordine di acquisto")} headers={[k("product"),l("Description","Descrizione"),l("Ordered","Ordinato"),l("Received","Ricevuto"),l("Outstanding","Residuo"),...(canCost ? [k("unitNetCost"),l("VAT %","IVA %"),l("Gross","Lordo")] : []),l("Batches","Lotti")]}>
          {po.items.map(line=><tr key={line.id}><th scope="row">{line.product_name} · {line.product_sku}</th><td>{line.description??line.product_name}</td><td>{line.ordered_quantity}</td><td>{line.received_quantity}</td><td>{remaining(line)}</td>{canCost && <><td>{typeof line.unit_cost_minor === "number" ? money(line.unit_cost_minor,line.price_decimals,language,line.currency??"EUR") : t("common.dash")}</td><td>{line.vat_basis_points==null?"—":line.vat_basis_points/100}</td><td>{line.gross_minor==null?"—":money(line.gross_minor,line.price_decimals,language,line.currency??"EUR")}</td></>}<td>{line.batches?.length ? line.batches.map(batch=><div key={batch.id}><button type="button" onClick={()=>{setTarget({batchId:batch.id,lineId:line.id});setQuantity(1);setReason(t("inventoryOps.supplierReturnReason"));setMode("batches");}}>{batch.lot_number}</button> {date(batch.expires_on)}</div>) : t("common.dash")}</td></tr>)}
        </Grid>
        {receivable && !showReceiptDialog && !reviewedMode && <div className="po-receipt">
          <h3 className="crm-home-band">{k("receive")}</h3>
          {assistedTools}{ddtFields}{receiptFields}{approval}
        </div>}
        {(receiveInDialog || assisted) && <Dialog open={showReceiptDialog} onOpenChange={next=>{if (!next && !lock.current) setReceiptDialogOpen(false);}}>
          <DialogContent className="crm-procurement-dialog crm-procurement-dialog-wide purchase-order-desk">
            <DialogHeader><DialogTitle>{assisted ? l("Review stock receipt","Verifica ricezione scorte") : l("Receive a batch","Ricevi un lotto")}</DialogTitle><DialogDescription>{po.number} · {po.supplier.name} · {po.location.name}</DialogDescription></DialogHeader>
            <div className="crm-procurement-dialog-body po-receipt">
              <p>{k("purchaseOrderReceiptDescription")}</p>
              {assistedTools}{ddtFields}{receiptFields}{approval}
              {(error || details.error) && <p role="alert">{error || translateError(details.error)}</p>}
            </div>
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>setReceiptDialogOpen(false)}>{k("cancel")}</Button>
              <Button type="button" size="sm" aria-label={assisted ? l("Post verified receipt","Registra ricezione verificata") : k("receiveOutstanding")} disabled={blocked || !validReceipt || !reviewed} onClick={()=>receiveEntered(true)}>{assisted ? l("Post verified receipt","Registra ricezione verificata") : k("receive")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>}
      </Section>}
      {mode==="batches" && <Section title={l("Batches and returns","Lotti e resi")}>
        <Grid label={l("Received batches","Lotti ricevuti")} headers={[k("batchLot"),k("product"),k("location"),l("On hand","Giacenza"),k("expiry")]}>
          {po.items.flatMap(line=>(line.batches??[]).map(batch=><tr key={batch.id} className={selectedBatch?.id===batch.id?"po-selected":undefined}><th scope="row"><button type="button" aria-pressed={selectedBatch?.id===batch.id} onClick={()=>{setTarget({batchId:batch.id,lineId:line.id});setQuantity(1);setReason(t("inventoryOps.supplierReturnReason"));}}>{batch.lot_number}</button></th><td>{line.product_name}</td><td>{po.location.name}</td><td>{batch.quantity_on_hand}</td><td>{date(batch.expires_on) || t("common.dash")}</td></tr>))}
        </Grid>
        {canReturn && selectedBatch && max>0 && <fieldset disabled={blocked} className="po-fields">
          <Field label={k("batchLot")}><output>{selectedBatch.lot_number}</output></Field>
          <Field label={l("Return quantity","Quantità da rendere")}><input type="number" min={1} max={max} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></Field>
          <Field label={t("common.reason")}><input minLength={3} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></Field>
        </fieldset>}
      </Section>}
      {canAccounting && mode==="invoice" && <Section title={k("invoice")}>
        <p>{l("Verification records the supplier invoice. It does not pay or transmit it.","La verifica registra la fattura fornitore. Non la paga e non la trasmette.")}</p>
        <fieldset disabled={!invoiceable || blocked} className="po-fields">
          <Field label={k("supplierInvoiceNumber")}><input maxLength={100} value={invoiceValues.number} onChange={e=>setInvoice({...invoiceValues,number:e.target.value})}/></Field>
          <Field label={l("Invoice due date","Scadenza fattura")}><input type="date" value={invoiceValues.due} onChange={e=>setInvoice({...invoiceValues,due:e.target.value})}/></Field>
        </fieldset>
      </Section>}
    </>}
  </div>;
}


