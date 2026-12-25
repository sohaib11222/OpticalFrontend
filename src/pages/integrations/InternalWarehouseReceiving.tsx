
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, PackageCheck, RefreshCw, History, Plus, Search } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { ApiError } from "../../../../contracts/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProductEditor } from "@/pages/eCommerce/AddProduct";
import type { WarehouseCategory, WarehouseAttribute, WarehouseProduct } from "@/pages/eCommerce/warehouse-product";
import { shopCalendarToday } from "@/lib/shop-calendar-date";
import { useWarehouseCopy, Command, Panel, Field, Readout, Photo, Status, Table, Pager, Loading, Failure, Details, placeName, MoneyValue } from "./InternalWarehouseParts";
import { warehouseApi, beginReceipt, receiptPayload, safePhotoUrl, type InternalWarehouseTab, type Envelope, type Receiving, type Paginator, type Candidate, type Receipt, type ReceiveLine, type ReceiptDraft, type ReceiptDraftLine } from "./internal-warehouse";

type Props={navigate:(tab:InternalWarehouseTab,order?:number,product?:number)=>void;setActions:(content:ReactNode)=>void};
type ReceiptBody = NonNullable<ReturnType<typeof receiptPayload>>;
function facts(source:ReceiveLine) {
  const snapshot=source.snapshot;
  const result:Record<string,string>={};
  for(const [key,value] of Object.entries(snapshot?.details??{}))if(typeof value==="string"||typeof value==="number")result[key]=String(value);
  return { category:snapshot?.category?.type, brand:result.brand??"", color:snapshot?.color??"", attributes:result };
}
function initialCategory(source:ReceiveLine):WarehouseCategory|"" {
  const type=source.snapshot?.category?.type;
  return type==="contact_lenses"?"contact_lenses":type==="contact_lens_solutions"?"contact_lens_solutions":""; // eyeglasses may be frames or sunglasses; operator chooses
}
function sourceAttributes(source:ReceiveLine):Partial<Record<WarehouseAttribute,string>> {
  const s=source.snapshot, a=facts(source).attributes;
  const numeric=(value:unknown,unit:string)=>typeof value==="string"&&new RegExp("^\\d+(?:[.,]\\d+)?\\s*(?:"+unit+")?$","i").test(value.trim())?value.trim().replace(new RegExp("\\s*"+unit+"$","i"),"").replace(",","."):undefined;
  const type=s?.category?.type;
  const values=type==="eyeglasses"?{frame_size:numeric(s?.lens_size,"mm"),bridge_size:numeric(s?.bridge_size,"mm"),temple_length:numeric(s?.temple_size,"mm")}:
    type==="contact_lenses"?{base_curve:numeric(a.base_curve,"mm"),diameter:numeric(a.diameter,"mm"),lenses_per_box:numeric(a.pack_size,"lenses?"),replacement_frequency:a.replacement_frequency}:
    type==="contact_lens_solutions"?{volume:numeric(a.volume_ml??a.volume,"ml"),pack_size:a.pack_size}:{};
  return Object.fromEntries(Object.entries(values).filter(([,value])=>typeof value==="string"&&value.trim()!=="")) as Partial<Record<WarehouseAttribute,string>>;
}
function CandidateSummary({candidate}: {candidate?:Candidate}) {
  const {l}=useWarehouseCopy();
  if(!candidate)return null;
  return <div className="crm-iw-candidate-info"><strong>{candidate.name} · {candidate.sku}</strong>
    <div>{[candidate.warehouse_category,candidate.brand,candidate.model,candidate.color].filter(Boolean).join(" / ")}</div>
    <small>{Object.entries(candidate.warehouse_attributes??{}).filter(([,v])=>v!=null&&v!=="").map(([key,v])=>key+": "+String(v)).join(" · ")}</small>
    {candidate.status&&<><span> </span><span>{l("Status","Stato")}: <Status status={candidate.status}/></span></>}
  </div>;
}
function ReceivingLineEditor({source,line,update,disabled,create,created}: {source:ReceiveLine;line:ReceiptDraftLine;update:(patch:Partial<ReceiptDraftLine>)=>void;disabled:boolean;create?:()=>void;created?:Candidate}) {
  const {l,t}=useWarehouseCopy();const [search,setSearch]=useState(""),[applied,setApplied]=useState("");
  const pinned=source.mapping_status==="mapped"&&!!source.mapped_product_id;
  const products=useApiResource<Paginator<WarehouseProduct>>(!pinned&&applied.trim()?"/products?"+new URLSearchParams({search:applied.trim(),page:"1"}):null);
  const matches=products.data?.data.filter(p=>p.status!=="archived")??[];
  const candidates=Array.from(new Map([...source.candidates,...matches.map(p=>({id:p.id,name:p.name,sku:p.sku,barcode:p.barcode,warehouse_category:p.warehouse_category,brand:p.brand,model:p.model,color:p.color,warehouse_attributes:p.warehouse_attributes,status:p.status})),...(created?[created]:[])].map(item=>[item.id,item])).values());
  // Keep a selected matching candidate visible during another search or page refresh.
  const chosenRef=useRef<Candidate|undefined>(undefined);
  const selected=candidates.find(item=>item.id===line.product_id)??(chosenRef.current?.id===line.product_id?chosenRef.current:undefined);
  if(selected)chosenRef.current=selected;
  const active=source.outstanding>0;
  return <article className="crm-iw-receive-item" aria-label={source.sku}>
    <h3 className="crm-home-band">{source.product_name} · {source.sku}</h3><section>
      <div className="crm-iw-kpis"><Readout label={l("Ordered","Ordinati")}>{source.ordered}</Readout><Readout label={l("Previously received","Già ricevuti")}>{source.received}</Readout><Readout label={l("Remaining","Residui")}>{source.outstanding}</Readout><Readout label={l("Matching status","Stato associazione")}><Status status={source.mapping_status}/></Readout></div>
      <Details values={[[l("Source category","Categoria origine"),source.snapshot?.category?.name],[l("Source colour","Colore origine"),source.snapshot?.color],[l("Frame / bridge / temple","Calibro / ponte / asta"),[source.snapshot?.lens_size,source.snapshot?.bridge_size,source.snapshot?.temple_size].filter(Boolean).join(" / ")||"—"],[l("Source specifications","Specifiche origine"),Object.entries(facts(source).attributes).map(([k,v])=>k+": "+v).join(" · ")||"—"],[l("Source charged unit price (tax basis not verified)","Prezzo unitario addebitato (base IVA non verificata)"),<MoneyValue value={source.unit_price}/>]]}/>
      {source.mapping_reason&&<p className="crm-vista-alert" role="status">{l("Identity review required","Verifica identità richiesta")}: {source.mapping_reason}</p>}{active&&<>
        <div className="crm-iw-fields"><Field label={l("Received now","Ricevuti ora")}><input type="number" min={0} max={source.outstanding} step={1} value={line.quantity} disabled={disabled} onChange={e=>update({quantity:e.target.value})}/></Field>
          <Field label={l("Local product","Prodotto locale")}><select disabled={disabled||pinned} value={line.product_id??""} onChange={e=>update({product_id:e.target.value?Number(e.target.value):null,identity_confirmed:false,identity_reference:""})}><option value="">{l("Choose verified local product","Scegli prodotto locale verificato")}</option>
          {selected&&!candidates.some(p=>p.id===selected.id)&&<option value={selected.id}>{selected.name} · {selected.sku}</option>}
          {pinned&&!candidates.some(p=>p.id===source.mapped_product_id)&&<option value={source.mapped_product_id??""}>{l("Mapped local product","Prodotto locale associato")} #{source.mapped_product_id}</option>}
          {candidates.map(p=><option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></Field>
        </div>
        {!pinned&&<form className="crm-vista-buttons" onSubmit={e=>{e.preventDefault();setApplied(search.trim());}}><label className="crm-vista-field" style={{flex:"1 1 220px"}}><span>{l("Search local products","Cerca prodotti locali")}</span><input value={search} onChange={e=>setSearch(e.target.value)} maxLength={100} disabled={disabled}/></label>
          <Command onClick={()=>setApplied(search.trim())} disabled={disabled||!search.trim()||products.loading}><Search aria-hidden="true" size={13}/>{t("common.search")}</Command>
          {create&&<Command onClick={create} disabled={disabled}><Plus aria-hidden="true" size={13}/>{l("Create product in catalogue","Crea prodotto nel catalogo")}</Command>}</form>}
        {products.error&&<Failure message={products.error}/>} {products.loading&&<Loading/>}
        {applied&&!products.loading&&!products.error&&!matches.length&&<p>{l("No matching local products found","Nessun prodotto locale trovato")}</p>}
        <CandidateSummary candidate={selected}/>
        <div className="crm-iw-fields">
          <Field label={l("Identity evidence / reference","Prova di identità / riferimento")}><input disabled={disabled} value={line.identity_reference} maxLength={500} onChange={e=>update({identity_reference:e.target.value,identity_confirmed:false})} placeholder={l("Barcode, label or verified reference","Codice a barre, etichetta o riferimento verificato")}/></Field>
          <Field label={l("Verified net unit cost","Costo unitario netto verificato")}><input type="text" inputMode="decimal" value={line.unit_cost} disabled={disabled} onChange={e=>update({unit_cost:e.target.value})} placeholder="EUR"/></Field>
          <Field label={l("VAT rate (%)","Aliquota IVA (%)")}><input type="text" inputMode="decimal" value={line.vat} disabled={disabled} onChange={e=>update({vat:e.target.value})} placeholder={l("Verified only","Solo verificata")}/></Field>
          <Field label={l("Lot number","Numero lotto")}><input value={line.lot_number} disabled={disabled} maxLength={100} onChange={e=>update({lot_number:e.target.value})}/></Field>
          <Field label={l("Expiry date","Scadenza")}><input type="date" value={line.expires_on} disabled={disabled} onChange={e=>update({expires_on:e.target.value})}/></Field>
          <Field label={l("Discrepancy note (if applicable)","Nota differenza (se applicabile)")}><input value={line.discrepancy_note} disabled={disabled} maxLength={500} onChange={e=>update({discrepancy_note:e.target.value})}/></Field>
        </div>
        <label className="crm-iw-check"><input type="checkbox" checked={line.identity_confirmed} disabled={disabled||!line.product_id} onChange={e=>update({identity_confirmed:e.target.checked})}/>{l("Confirm identity","Conferma identità")} — {l("verified exact item and attributes, no guessed data","articolo e attributi esatti verificati, nessun dato ipotizzato")}</label>
        <p className="crm-iw-note">{l("Use the physical package and verified invoice or supplier price evidence. If the local SKU differs or source attributes are incomplete, document the identity reference. Damaged or excess goods must not enter saleable stock.","Usa la confezione fisica e fattura o prova prezzo del fornitore verificata. Se lo SKU locale è diverso o gli attributi sono incompleti, documenta l'identità. Merce danneggiata o in eccesso non entra nelle scorte vendibili.")}</p>
      </>}
    </section></article>;
}


export function ReceivingWorkbench({orderId,navigate,setActions}:Props&{orderId:number}) {
  const {l,t}=useWarehouseCopy();const {user}=useSession();const today=shopCalendarToday(user?.shop?.timezone);
  const data=useApiResource<Envelope<Receiving>>(warehouseApi+"/orders/"+orderId+"/receiving");
  const order=data.error?undefined:data.data?.data;
  const [draft,setDraft]=useState<ReceiptDraft|null>(null),[review,setReview]=useState<ReceiptBody|null>(null),[receiptUncertain,setReceiptUncertain]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[saved,setSaved]=useState<Receipt|null>(null);
  const [productLine,setProductLine]=useState<ReceiveLine|null>(null),[productSaving,setProductSaving]=useState(false);
  const [created,setCreated]=useState<Record<number,Candidate>>({}),[issueLine,setIssueLine]=useState<ReceiveLine|null>(null);
  const [issueKind,setIssueKind]=useState("short"),[issueQty,setIssueQty]=useState("1"),[issueNote,setIssueNote]=useState(""),[issueKey,setIssueKey]=useState("");
  const posting=useRef(false);const canCreate=user?.permissions.includes("products.write")&&user.permissions.includes("products.create");
  useEffect(()=>{if(order&&!draft&&!saved)setDraft(beginReceipt(order,today));},[order,draft,saved,today]);
  const patch=(values:Partial<ReceiptDraft>)=>setDraft(previous=>previous?{...previous,...values}:null);
  const update=(id:number,values:Partial<ReceiptDraftLine>)=>setDraft(previous=>previous?{...previous,lines:previous.lines.map(line=>line.order_item_id===id?{...line,...values}:line)}:null);
  const valid=!!(draft&&order&&draft.received_on<=today&&receiptPayload(draft,order,"review-key")&&draft.lines.filter(line=>Number(line.quantity)>0).every(line=>line.identity_reference.trim().length>=3));
  const openReview=useCallback(()=>{
    if(!draft||!order||!valid||posting.current)return;const body=receiptPayload(draft,order,crypto.randomUUID());if(body){setError("");setReceiptUncertain(false);setReview(body);}
  },[draft,order,valid]);
  async function confirm() {
    if(!review||posting.current)return;posting.current=true;setBusy(true);setError("");setMessage("");
    try {const response=await api.post<Envelope<Receipt | {receipt:Receipt}>>(warehouseApi+"/orders/"+orderId+"/receiving",review);
      const receipt="receipt" in response.data?response.data.receipt:response.data;setSaved(receipt);setMessage(l("Receipt confirmed. Local stock has been posted once.","Ricezione confermata. Scorte locali caricate una sola volta."));setReview(null);setReceiptUncertain(false);setDraft(null);data.reload();}
    catch(cause){setError(cause instanceof Error?cause.message:t("common.requestFailed"));
      // A known validation failure can be revised. A timeout/unknown error retains the
      // exact request and confirmation key; retrying the modal is idempotent.
      if(cause instanceof ApiError&&[400,403,404,409,422].includes(cause.status)){setReview(null);setReceiptUncertain(false);data.reload();}else setReceiptUncertain(true);}
    finally{posting.current=false;setBusy(false);}
  }
  function openIssue(source:ReceiveLine) {setIssueLine(source);setIssueKey(crypto.randomUUID());setIssueKind("short");setIssueQty("1");setIssueNote("");setError("");}
  async function recordIssue() {
    if(!issueLine||posting.current||!Number.isSafeInteger(Number(issueQty))||Number(issueQty)<1||issueNote.trim().length<3)return;
    posting.current=true;setBusy(true);setError("");
    try {await api.post(warehouseApi+"/orders/"+orderId+"/discrepancies",{creation_key:issueKey,order_item_id:issueLine.order_item_id,kind:issueKind,quantity:Number(issueQty),note:issueNote.trim()});setIssueLine(null);setMessage(l("Discrepancy recorded for review. No stock or wallet movement was posted.","Differenza registrata per verifica. Nessun movimento di magazzino o wallet registrato."));data.reload();}
    catch(cause){setError(cause instanceof Error?cause.message:t("common.requestFailed"));}
    finally{posting.current=false;setBusy(false);}
  }
  const restart=()=>{setSaved(null);setDraft(order?beginReceipt(order,today):null);setMessage("");setError("");};
  useEffect(()=>{setActions(<><button onClick={openReview} disabled={!valid||busy||!!saved}><PackageCheck aria-hidden="true"/>{l("Review receipt","Verifica ricezione")}</button><button onClick={()=>navigate("orders",orderId)} disabled={busy}><ArrowLeft aria-hidden="true"/>{l("Back to order","Torna all'ordine")}</button><button onClick={data.reload} disabled={data.loading||busy||!!review}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button><button onClick={()=>navigate("history")} disabled={busy}><History aria-hidden="true"/>{l("Receiving history","Storico ricezioni")}</button></>)},[setActions,openReview,valid,busy,saved,navigate,orderId,data.reload,data.loading,review,l,t]);
  if(data.error)return <Failure message={data.error} retry={data.reload}/>;
  if(!order)return <Loading label={l("Loading receiving options","Caricamento opzioni di ricezione")}/>;
  const accepted=draft?.lines.reduce((sum,line)=>sum+(Number(line.quantity)||0),0)??0;
  const issueRows=(order as Receiving&{discrepancies?:Array<Record<string,unknown>>}).discrepancies??[];
  return <>
    {error&&<Failure message={error}/>} {message&&<p className="crm-iw-note" role="status">{message}</p>}
    {saved?<Panel title={l("Receipt confirmed","Ricezione confermata")}><div className="crm-iw-kpis"><Readout label={l("Receipt","Ricezione")}>{saved.reference??saved.id}</Readout><Readout label={l("Posted quantity","Quantità caricata")}>{saved.quantity_total}</Readout><Readout label={l("Date","Data")}>{saved.received_on}</Readout></div><div className="crm-vista-buttons"><Command onClick={()=>navigate("orders",orderId)}>{l("Back to order","Torna all'ordine")}</Command><Command onClick={()=>navigate("history")}>{l("Receiving history","Storico ricezioni")}</Command>{order.eligible&&order.lines.some(line=>line.outstanding>0)&&<Command primary disabled={data.loading} onClick={restart}>{l("Receive more","Ricevi altro")}</Command>}</div></Panel>:!order.eligible?<Panel title={l("Receiving not available","Ricezione non disponibile")}><p role="status">{order.reason||l("Only paid, delivered orders with outstanding physical quantities are eligible.","Sono idonei solo gli ordini pagati, consegnati e con quantità fisiche residue.")}</p><Command onClick={()=>navigate("orders",orderId)}>{l("Back to order","Torna all'ordine")}</Command></Panel>:draft&&<>
      <Panel title={l("Receive products","Ricevi prodotti")+" · "+order.order_number}>
        <div className="crm-iw-fields">
          <Field label={l("Location","Ubicazione")}><select value={draft.location_id} disabled={busy||!!review} onChange={e=>patch({location_id:e.target.value})}><option value="">{l("Select location","Seleziona ubicazione")}</option>{order.locations.map(place=><option key={place.id} value={place.id}>{place.name}</option>)}</select></Field>
          <Field label={l("Receipt date","Data ricezione")}><input type="date" max={today} value={draft.received_on} disabled={busy||!!review} onChange={e=>patch({received_on:e.target.value})}/></Field>
          <Field label={l("Supplier","Fornitore")}><select value={draft.supplier_id} disabled={busy||!!review} onChange={e=>patch({supplier_id:e.target.value})}><option value="">{l("Select verified supplier","Seleziona fornitore verificato")}</option>{order.suppliers.map(supplier=><option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field>
          <Field label={l("DDT number","Numero DDT")}><input value={draft.document_number} maxLength={100} disabled={busy||!!review} onChange={e=>patch({document_number:e.target.value,...(!e.target.value.trim()?{declared_quantity:""}:{})})}/></Field>
          <Field label={l("DDT date","Data DDT")}><input type="date" value={draft.document_date} disabled={busy||!!review} onChange={e=>patch({document_date:e.target.value})}/></Field>
          {draft.document_number.trim()&&<Field label={l("Declared DDT quantity (optional)","Quantità dichiarata DDT (facoltativa)")}><input type="number" min={1} max={100000000} value={draft.declared_quantity} disabled={busy||!!review} onChange={e=>patch({declared_quantity:e.target.value})}/></Field>}<Field label={l("Evidence reference","Riferimento prova")}><input value={draft.evidence_reference} maxLength={500} disabled={busy||!!review} onChange={e=>patch({evidence_reference:e.target.value})} placeholder={l("Actual invoice / packaging reference","Riferimento fattura / confezione reale")}/></Field>
        </div>
        <Field label={l("Receipt notes and exceptions","Note ricezione e anomalie")}><textarea value={draft.notes} maxLength={2000} disabled={busy||!!review} onChange={e=>patch({notes:e.target.value})}/></Field>
        <p>{l("Select the actual verified supplier and location. Enter both DDT number and date if an authentic numbered delivery note exists; otherwise use a distinct actual physical receipt reference. Verified net unit cost is required; VAT is required for a DDT. Never assume net/gross tax treatment, shipping allocation or fabricate document identity.","Seleziona fornitore e ubicazione verificati. Inserisci numero e data DDT solo se esiste un documento autentico; altrimenti usa un riferimento fisico distinto. Costo unitario netto verificato obbligatorio; IVA obbligatoria per DDT. Non ipotizzare trattamento fiscale, spese o identità documentale.")}</p>
      </Panel>
      <Panel title={l("Product matching and accepted quantities","Associazione prodotti e quantità accettate")}>
        {order.lines.map(source=>{const line=draft.lines.find(d=>d.order_item_id===source.order_item_id);return line?<div key={source.order_item_id} className="crm-iw-content">
          <ReceivingLineEditor source={source} line={line} update={values=>update(source.order_item_id,values)} disabled={busy||!!review} create={canCreate?()=>setProductLine(source):undefined} created={created[source.order_item_id]}/>
          <Command disabled={busy||!!review} onClick={()=>openIssue(source)}>{l("Record discrepancy","Registra differenza")} · {source.sku}</Command>
        </div>:null;})}
      </Panel>
      <Panel title={l("Physical confirmation","Conferma fisica")}><label className="crm-iw-check"><input type="checkbox" checked={draft.physical_confirmed} disabled={busy||!!review} onChange={e=>patch({physical_confirmed:e.target.checked})}/>{l("I confirm the accepted products are physically present in the selected location.","Confermo che i prodotti accettati sono fisicamente presenti nell'ubicazione selezionata.")}</label>
        <p>{l("Accepted units in this receipt","Unità accettate in questa ricezione")}: <strong>{accepted}</strong></p>
        {!valid&&<p>{l("Complete the verified supplier, location, evidence, accepted quantity, product identity and net cost; add required VAT for DDT and confirm physical receipt before reviewing.","Completa fornitore, ubicazione, prova, quantità accettata, identità e costo netto verificati; aggiungi IVA richiesta per DDT e conferma la ricezione fisica.")}</p>}
        <Command primary onClick={openReview} disabled={!valid||busy}>{l("Review receipt","Verifica ricezione")}</Command>
      </Panel>
    </>}
    {order.existing_receipts?.length>0&&<Panel title={l("Previously posted receipts","Ricezioni registrate")}><Table label={l("Previously posted receipts","Ricezioni registrate")} headers={[l("Receipt","Ricezione"),l("Date","Data"),l("Quantity","Quantità"),l("Returned","Resi")]}>{order.existing_receipts.map(receipt=><tr key={receipt.id}><td>{receipt.reference??receipt.id}</td><td>{receipt.received_on}</td><td>{receipt.quantity_total}</td><td>{receipt.returned_quantity_total??"—"}</td></tr>)}</Table></Panel>}
    {issueRows.length>0&&<Panel title={l("Discrepancies recorded for review","Differenze registrate da verificare")}><Table label={l("Discrepancies","Differenze")} headers={[l("Item","Articolo"),l("Type","Tipo"),l("Quantity","Quantità"),l("Note","Nota")]}>{issueRows.map((issue,index)=><tr key={String(issue.id??index)}><td>{String(issue.source_sku??issue.order_item_id??"—")}</td><td>{String(issue.kind??"—")}</td><td>{String(issue.quantity??"—")}</td><td>{String(issue.note??"—")}</td></tr>)}</Table></Panel>}
    {review&&<Dialog open onOpenChange={open=>{if(!open&&!busy&&!receiptUncertain)setReview(null)}}><DialogContent className="crm-iw-dialog" onEscapeKeyDown={e=>{if(busy||receiptUncertain)e.preventDefault()}} onInteractOutside={e=>{if(busy||receiptUncertain)e.preventDefault()}}>
      <DialogHeader><DialogTitle>{l("Review stock receipt","Rivedi ricezione merci")}</DialogTitle><DialogDescription>{order.order_number} · {l("Post accepted physical quantities only","Registra solo le quantità fisiche accettate")}</DialogDescription></DialogHeader>
      <DialogBody><div className="crm-iw-content">{error&&<Failure message={error}/>}
        {receiptUncertain&&<p role="alert" className="crm-iw-note">{l("Receipt outcome is not yet confirmed. Retry the exact same confirmation; do not create a new receipt or change its quantities.","Esito ricezione non confermato. Riprova la stessa conferma; non creare una nuova ricezione né modificare le quantità.")}</p>}<Details values={[[l("Location","Ubicazione"),order.locations.find(place=>place.id===review.location_id)?.name],[l("Supplier","Fornitore"),order.suppliers.find(place=>place.id===review.supplier_id)?.name],[l("Receipt date","Data ricezione"),review.received_on],[l("Evidence reference","Riferimento prova"),review.evidence_reference],[l("Actual DDT","DDT reale"),review.document_number]]}/>
        <Table label={l("Receipt summary","Riepilogo ricezione")} headers={[l("Item","Articolo"),l("Local product ID","ID prodotto locale"),l("Receive now","Ricevi ora"),l("Verified net unit cost","Costo netto verificato")]}>{review.lines.map(line=><tr key={line.order_item_id}><td>{order.lines.find(source=>source.order_item_id===line.order_item_id)?.sku}</td><td>{line.product_id}</td><td>{line.quantity}</td><td><MoneyValue value={line.unit_cost}/></td></tr>)}</Table>
        <p className="crm-iw-note">{l("Confirmation posts these quantities once through the local receiving ledger. No wallet debit, central stock change or duplicate payable is created. Corrections require audited existing workflows.","La conferma registra queste quantità una sola volta nel registro locale. Nessun addebito wallet, variazione magazzino centrale o debito duplicato. Le rettifiche richiedono i flussi tracciati esistenti.")}</p>
      </div></DialogBody><DialogFooter><Command onClick={()=>setReview(null)} disabled={busy||receiptUncertain}>{l("Edit receipt","Modifica ricezione")}</Command><Command primary onClick={()=>void confirm()} disabled={busy}>{l("Confirm receipt","Conferma ricezione")}</Command></DialogFooter>
    </DialogContent></Dialog>}
    {productLine&&<Dialog open onOpenChange={open=>{if(!open&&!productSaving)setProductLine(null)}}><DialogContent className="crm-iw-product-dialog" onEscapeKeyDown={e=>{if(productSaving)e.preventDefault()}} onInteractOutside={e=>{if(productSaving)e.preventDefault()}}>
      <DialogHeader><DialogTitle>{l("Create product in catalogue","Crea prodotto nel catalogo")}</DialogTitle><DialogDescription>{l("Use the existing product editor. Review source identity, enter required retail price and upload the actual clean product image. The product is created with zero stock and is not published automatically.","Usa l'editor prodotti esistente. Verifica identità, inserisci prezzo al dettaglio e carica la foto effettiva. Il prodotto viene creato con scorte zero e non viene pubblicato automaticamente.")}</DialogDescription></DialogHeader>
      <DialogBody><div className="crm-iw-source-preview"><Photo url={productLine.snapshot?.image_url} name={productLine.product_name}/><div><strong>{productLine.product_name} · {productLine.sku}</strong><p>{l("Review the source image and use the existing upload controls for the actual photo.","Verifica la foto origine e usa i controlli di caricamento esistenti per la foto effettiva.")}</p>{safePhotoUrl(productLine.snapshot?.image_url)&&<a href={safePhotoUrl(productLine.snapshot?.image_url)} className="crm-vista-button" target="_blank" rel="noopener noreferrer">{l("Open source photo","Apri foto origine")}</a>}</div></div>
        <ProductEditor stockEntry={{category:initialCategory(productLine),prefill:{name:productLine.product_name,sku:productLine.sku,description:productLine.snapshot?.description??"",brand:facts(productLine).brand,color:facts(productLine).color,material:facts(productLine).attributes.material??"",warehouse_attributes:sourceAttributes(productLine),supplier_id:draft?.supplier_id?Number(draft.supplier_id):null},onSavingChange:setProductSaving,onCancel:()=>{if(!productSaving)setProductLine(null)},onCreated:product=>{setCreated(previous=>({...previous,[productLine.order_item_id]:{id:product.id,name:product.name,sku:product.sku,barcode:product.barcode,warehouse_category:product.warehouse_category,brand:product.brand,model:product.model,color:product.color,warehouse_attributes:product.warehouse_attributes,status:product.status}}));update(productLine.order_item_id,{product_id:product.id,identity_confirmed:false,identity_reference:""});setProductLine(null)}}}/>
      </DialogBody></DialogContent></Dialog>}
    {issueLine&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setIssueLine(null)}}><DialogContent><DialogHeader><DialogTitle>{l("Record discrepancy","Registra differenza")}</DialogTitle><DialogDescription>{issueLine.sku} · {l("For review only; no stock or wallet action","Solo per revisione; nessuna azione su scorte o wallet")}</DialogDescription></DialogHeader>
      <DialogBody><div className="crm-iw-content">{error&&<Failure message={error}/>}<Field label={l("Discrepancy type","Tipo differenza")}><select value={issueKind} disabled={busy} onChange={e=>setIssueKind(e.target.value)}><option value="short">{l("Short delivery","Consegna incompleta")}</option><option value="damaged">{l("Damaged","Danneggiato")}</option><option value="excess">{l("Excess delivery","Consegna eccedente")}</option><option value="other">{l("Other","Altro")}</option></select></Field><Field label={l("Quantity","Quantità")}><input type="number" min={1} value={issueQty} disabled={busy} onChange={e=>setIssueQty(e.target.value)}/></Field><Field label={l("Note","Nota")}><textarea disabled={busy} value={issueNote} onChange={e=>setIssueNote(e.target.value)} maxLength={500}/></Field></div></DialogBody><DialogFooter><Command disabled={busy} onClick={()=>setIssueLine(null)}>{t("common.cancel")}</Command><Command primary disabled={busy||!Number.isSafeInteger(Number(issueQty))||Number(issueQty)<1||issueNote.trim().length<3} onClick={()=>void recordIssue()}>{l("Record discrepancy","Registra differenza")}</Command></DialogFooter>
    </DialogContent></Dialog>}
  </>;
}


export function ReceiptHistory({navigate,setActions}:Props) {
  const {l,t}=useWarehouseCopy();const {user}=useSession();const [page,setPage]=useState(1),[search,setSearch]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[detailId,setDetailId]=useState<number|null>(null),[locationFilter,setLocationFilter]=useState("");
  const options=useApiResource<Envelope<{locations:{id:number;name:string}[]}>>(user?.permissions.includes("stock.read")?"/warehouse/stock-filters":null);
  const params=new URLSearchParams({page:String(page)});if(search.trim())params.set("search",search.trim());if(locationFilter)params.set("location_id",locationFilter);if(from)params.set("date_from",from);if(to)params.set("date_to",to);
  const list=useApiResource<Envelope<Paginator<Receipt>>|Paginator<Receipt>>(warehouseApi+"/receipts?"+params);
  const records=list.error||!list.data?undefined:("current_page" in list.data?list.data:list.data.data);
  const detail=useApiResource<Envelope<Receipt>>(detailId?warehouseApi+"/receipts/"+detailId:null);
  useEffect(()=>{setActions(<><button onClick={list.reload} disabled={list.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button><button onClick={()=>navigate("orders")}><ArrowLeft aria-hidden="true"/>{l("My Warehouse Orders","I miei ordini di magazzino")}</button>{user?.permissions.includes("stock.read")&&<Link to="/warehouse/movements">{l("Stock movements","Movimenti di magazzino")}</Link>}</>)},[setActions,list.reload,list.loading,navigate,l,t,user?.permissions]);
  const receipt=detail.error?undefined:detail.data?.data;
  const lines=receipt?.lines??[];
  const value=(obj:Record<string,unknown>,key:string)=>typeof obj[key]==="string"||typeof obj[key]==="number"?String(obj[key]):"—";
  const location=placeName(receipt?.location);
  return <>
    <div className="crm-iw-fields filters"><Field label={l("Search reference","Cerca riferimento")}><input value={search} type="search" maxLength={100} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></Field><Field label={l("Location","Ubicazione")}><select value={locationFilter} onChange={e=>{setLocationFilter(e.target.value);setPage(1)}}><option value="">{l("All locations","Tutte le ubicazioni")}</option>{options.data?.data.locations.map(place=><option key={place.id} value={place.id}>{place.name}</option>)}</select></Field><Field label={l("Date from","Data da")}><input type="date" value={from} onChange={e=>{setFrom(e.target.value);setPage(1)}}/></Field><Field label={l("Date to","Data a")}><input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(1)}}/></Field></div>
    <Panel title={l("Receiving history","Storico ricezioni")}>{list.error?<Failure message={list.error} retry={list.reload}/>:!records?<Loading/>:!records.data.length?<p>{l("No receipts have been posted","Nessuna ricezione registrata")}</p>:<Table label={l("Receipt history","Storico ricezioni")} headers={[l("Receipt","Ricezione"),l("Remote order","Ordine remoto"),l("Date","Data"),l("Location","Ubicazione"),l("Qty","Qtà"),l("Returned","Resi"),l("Operator","Operatore"),t("common.actions")]}>{records.data.map(row=><tr key={row.id}><td>{row.reference??row.id}</td><td><button className="crm-vista-button" onClick={()=>navigate("orders",row.order_id)}>{row.order_number}</button></td><td>{row.received_on}</td><td>{placeName(row.location)}</td><td>{row.quantity_total}</td><td>{row.returned_quantity_total??"—"}</td><td>{row.operator_name??"—"}</td><td><Command onClick={()=>setDetailId(row.id)}>{l("Open receipt","Apri ricezione")}</Command></td></tr>)}</Table>}
      <Pager page={page} setPage={setPage} data={records} loading={list.loading}/></Panel>
    <div className="crm-iw-note">{l("Receipt history links warehouse purchases to the existing local purchase receipt and stock movement ledger. Corrections are audited; refunds are not triggered here.","Lo storico lega gli acquisti alle ricezioni e ai movimenti locali esistenti. Le rettifiche sono tracciate; qui non vengono avviati rimborsi.")}</div>
    {detailId&&<Dialog open onOpenChange={open=>{if(!open)setDetailId(null)}}><DialogContent className="crm-iw-dialog"><DialogHeader><DialogTitle>{l("Receipt details","Dettagli ricezione")}</DialogTitle><DialogDescription>{receipt?.reference??detailId}</DialogDescription></DialogHeader><DialogBody><div className="crm-iw-content">
      {detail.error?<Failure message={detail.error} retry={detail.reload}/>:!receipt?<Loading/>:<>
        <Details values={[[l("Remote order","Ordine remoto"),receipt.order_number],[l("Receipt date","Data ricezione"),receipt.received_on],[l("Location","Ubicazione"),location],[l("Supplier","Fornitore"),placeName(receipt.supplier)],[l("Operator","Operatore"),receipt.operator_name],[l("Qty posted","Qtà registrata"),receipt.quantity_total],[l("Qty returned","Qtà resa"),receipt.returned_quantity_total],[l("Payment","Pagamento"),l("Paid externally (Vista Wallet)","Pagato esternamente (Wallet Vista)")] ]}/>
        <Table label={l("Posted stock lines","Righe di magazzino registrate")} headers={[l("SKU / item","SKU / articolo"),l("Product ID","ID prodotto"),l("Quantity","Quantità"),l("Returned","Resi"),l("Movement","Movimento")]}>{lines.map((line,index)=><tr key={String(line.id??index)}><td>{value(line,"sku")} · {value(line,"product_name")}</td><td>{value(line,"product_id")}</td><td>{value(line,"quantity")}</td><td>{value(line,"returned_quantity")}</td><td>{value(line,"stock_movement_id")}</td></tr>)}</Table>
        <div className="crm-vista-buttons"><Command onClick={()=>{setDetailId(null);navigate("orders",receipt.order_id)}}>{l("Open remote order","Apri ordine remoto")}</Command>
          {user?.permissions.includes("stock.read")&&<Link className="crm-vista-button" to={"/warehouse/movements"}>{l("Open stock history","Apri storico movimenti")}</Link>}
          {user?.permissions.includes("procurement.read")&&<Link className="crm-vista-button" to={receipt.source_type==="supplier_delivery"?"/warehouse/deliveries?delivery="+receipt.source_id:"/inventory/operations?section=orders&order="+receipt.source_id}>{l("Open canonical receipt","Apri ricezione originale")}</Link>}
        </div>
      </>}
    </div></DialogBody><DialogFooter><Command onClick={()=>setDetailId(null)}>{t("common.close")}</Command></DialogFooter></DialogContent></Dialog>}
  </>;
}




