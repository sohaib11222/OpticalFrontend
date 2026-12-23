import { useState, type ReactNode } from "react";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogBody } from "@/components/ui/dialog";
import { documentsAccess,isFiscalKind } from "@/lib/documents-workspace-access";
import { FiscalDocuments } from "./FiscalCompliancePanels";
import PurchaseOrders from "@/pages/eCommerce/ProcurementPurchaseOrders";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import SupplierDeliveries from "./SupplierDeliveries";
import SupplierInvoices, { PurchaseCreditNotes, SupplierSchedule } from "./SupplierInvoices";
import BusinessDocumentRegister from "./BusinessDocumentRegister";
import "./financial-administration-desktop.css";
import "./administration-documents-workspace.css";

const documentGroups = [
  { en: "Purchases", it: "Acquisti", items: [
    ["incoming_ddt","Incoming supplier DDT","DDT fornitore in entrata"],
    ["purchase_invoice","Purchase invoice","Fattura di acquisto"],
    ["purchase_order","Purchase order","Ordine di acquisto"],
    ["purchase_credit_note","Purchase credit note","Nota di credito acquisti"],
  ] },
  { en: "Sales", it: "Vendite", items: [
    ["retail_invoice","Retail invoice","Fattura al dettaglio"],
    ["wholesale_invoice","Wholesale invoice","Fattura all'ingrosso"],
    ["sales_credit_note","Sales credit note","Nota di credito vendite"],
    ["quotation","Quotation","Preventivo"],
    ["payment_receipt","Payment receipt","Quietanza"],
    ["professional_receipt","Professional receipt","Ricevuta professionale"],
  ] },
  { en: "Transport & warehouse", it: "Trasporto e magazzino", items: [
    ["outgoing_ddt","Outgoing transport DDT","DDT di trasporto in uscita"],
    ["wholesale_ddt","Wholesale transport DDT","DDT all'ingrosso"],
    ["receiving_report","Goods receiving report","Report di carico"],
  ] },
  { en: "Internal & other", it: "Documenti interni e altri", items: [
    ["internal_document","Internal document","Documento interno"],
    ["templates","Configurable templates","Modelli configurabili"],
  ] },
] as const;
const purchaseTypes = new Set(["incoming_ddt","purchase_invoice","purchase_credit_note"]);
const knownTypes = documentGroups.flatMap(group => group.items.map(item => item[0]));
const identifier = (raw: string | null): number | undefined => raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw)>0 ? Number(raw) : undefined;
function useWindowAccess() {
  const { user } = useSession();
  const can = (p:string) => user?.permissions.includes(p) === true;
  const finance = can("financial.accounting");
  return { accounting: finance && can("accounting.read"), supplierFinance: finance && can("accounting.read") && can("financial.cost"), fiscal: finance && can("fiscal.read"), receive: can("procurement.read") && can("stock.read") };
}
function useWindowLinks() {
  const navigate=useNavigate();
  const location=useLocation();
  const related=(path:string,params:Record<string,string>)=>navigate(path+"?"+new URLSearchParams(params).toString(),{state:{relatedFrom:location.pathname+location.search}});
  const back=(location.state as {relatedFrom?:unknown}|null)?.relatedFrom;
  const safeBack=typeof back==="string" && /^\/(administration\/(documents|supplier-schedule)|warehouse\/(deliveries|entries)|documents)(\?|$)/.test(back) ? back : undefined;
  const navbar=location.pathname==="/documents"||safeBack==="/documents"||safeBack?.startsWith("/documents?");
  const documentPath=navbar?"/documents":"/administration/documents";
  const view=navbar?{view:"business"} as Record<string,string>:{} as Record<string,string>;
  return {
    openInvoice:(id:number)=>related(documentPath,{...view,type:"purchase_invoice",invoice:String(id)}),
    openDelivery:(id:number)=>related(documentPath,{...view,type:"incoming_ddt",delivery:String(id)}),
    createInvoice:(deliveryId:number,supplierId:number)=>related(documentPath,{...view,type:"purchase_invoice",delivery:String(deliveryId),supplier:String(supplierId)}),
    openSchedule:(id?:number)=>related("/administration/supplier-schedule",id?{invoice:String(id)}:{}),
    safeBack,
  };
}
function WindowHeader({title,back,close,children}:{title:string;back?:string;close:string;children?:ReactNode}) {
  const { language }=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
  return <header className="adm-window-heading"><h1>{title}</h1><div className="adm-window-commands">{children}{back && <Link className="fa-command" to={back}>{l("Back to related record","Torna al documento collegato")}</Link>}<Link className="fa-command" to={close}>{l("Close","Chiudi")}</Link></div></header>;
}
const chooserGroups = [
 {en:"Delivery note (DDT)",it:"Documento di trasporto (DDT)",items:[["incoming_ddt","Incoming supplier DDT","DDT fornitore in entrata"],["outgoing_ddt","Outgoing transport DDT","DDT di trasporto in uscita"],["wholesale_ddt","Wholesale DDT","DDT all’ingrosso"]]},
 {en:"Invoice",it:"Fattura",items:[["purchase_invoice","Purchase invoice","Fattura di acquisto"],["retail_invoice","Retail invoice (internal fiscal draft)","Fattura al dettaglio (bozza fiscale)","fiscal"],["wholesale_invoice","Wholesale invoice (internal fiscal draft)","Fattura all’ingrosso (bozza fiscale)","fiscal"],["retail_invoice","Register external retail invoice","Registra fattura al dettaglio esterna"],["wholesale_invoice","Register external wholesale invoice","Registra fattura all’ingrosso esterna"]]},
 {en:"Purchase order",it:"Ordine di acquisto",items:[["purchase_order","Purchase order","Ordine di acquisto"]]},
 {en:"Credit note",it:"Nota di credito",items:[["purchase_credit_note","Purchase credit note","Nota di credito acquisti"],["sales_credit_note","Sales credit note (internal fiscal draft)","Nota di credito vendite (bozza fiscale)","fiscal"],["sales_credit_note","Register external sales credit note","Registra nota di credito vendite esterna"]]},
 {en:"Internal document",it:"Documento interno",items:[["internal_document","Internal document / template","Documento interno / modello"]]},
 {en:"Other existing types",it:"Altri tipi esistenti",items:[["quotation","Quotation","Preventivo"],["payment_receipt","Payment receipt","Quietanza"],["professional_receipt","Professional receipt (internal draft)","Ricevuta professionale (bozza)","fiscal"],["professional_receipt","Register external professional receipt","Registra ricevuta professionale esterna"],["receiving_report","Goods receiving report","Report di carico"]]},
] as const;
const isFiscalChoice=(item:readonly string[])=>item[3]==="fiscal";
export function AdministrationDocuments({navbar=false}:{navbar?:boolean}={}) {
 const {language,t}=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
 const {user}=useSession();const unified=documentsAccess(user?.permissions,user?.role);const location=useLocation();
 const access=useWindowAccess();const links=useWindowLinks();
 const [params,setParams]=useSearchParams();
 const requested=params.get("type")??"";
 const isKnown=knownTypes.includes(requested as typeof knownTypes[number])&&(navbar||requested!=="purchase_order");
 const first=unified.readType("incoming_ddt")?"incoming_ddt":unified.procurement?"purchase_order":unified.fiscal?"retail_invoice":"internal_document";
 const type=isKnown?requested:navbar?first:"incoming_ddt";
 const canonicalFiscal=navbar&&isFiscalKind(type)&&(params.get("fiscal")==="1"||!unified.accounting);
 const startNew=navbar&&(params.get("newDocument")==="1"||params.get("new")==="1");
 const [showTypes,setShowTypes]=useState(navbar?!startNew:!requested||!purchaseTypes.has(type));
 const [chooser,setChooser]=useState(false);
 const [sequence,setSequence]=useState(0);
 const canType=(key:string,fiscal=false)=>navbar?(unified.readType(key,fiscal)||(!fiscal&&isFiscalKind(key)&&unified.fiscal)):access.accounting&&(!["purchase_invoice","purchase_credit_note"].includes(key)||access.supplierFinance)&&(!isFiscalKind(key)||access.fiscal);
 const canCreate=chooserGroups.some(g=>g.items.some(item=>unified.createType(item[0],isFiscalChoice(item))));
 const selectType=(key:string,fiscal=false,newRecord=false)=>{
  const next=new URLSearchParams(navbar?{view:"business",type:key}:{type:key});
  if(fiscal)next.set("fiscal","1");if(newRecord)next.set("newDocument","1");
  setParams(next);setShowTypes(navbar?!newRecord:!purchaseTypes.has(key));if(newRecord){setSequence(v=>v+1);setChooser(false);}
 };
 if(navbar?!unified.business:!access.accounting)return <section className="crm-finance-desk"><h1>{l("Documents","Documenti")}</h1><p role="alert">{t("admin.noAccess")}</p></section>;
 return <section className="crm-finance-desk adm-window" aria-label={navbar?l("Business Documents","Documenti aziendali"):l("Administration documents","Documenti di amministrazione")}>
  {navbar?<header className="adm-window-heading"><h1>{l("Documents / Business Documents","Documenti / Documenti aziendali")}</h1><div className="adm-window-commands"><button type="button" className="fa-command" aria-expanded={showTypes} onClick={()=>setShowTypes(v=>!v)}>{l("Document types","Tipi di documento")}</button>{unified.archive&&<Link className="fa-command" to="/documents?view=archive">{l("File Archive","Archivio file")}</Link>}{canCreate&&<button className="fa-command fa-primary" type="button" onClick={()=>setChooser(true)}>{l("New Document","Nuovo documento")}</button>}{unified.supplierFinance&&<Link className="fa-command" to="/administration/supplier-schedule" state={{relatedFrom:location.pathname+location.search}}>{l("Supplier payment schedule","Scadenzario fornitori")}</Link>}{links.safeBack&&<Link className="fa-command" to={links.safeBack}>{l("Back to related record","Torna al documento collegato")}</Link>}</div></header>:
   <WindowHeader title={l("Administration / Documents","Amministrazione / Documenti")} back={links.safeBack} close="/administration">
    <button type="button" className="fa-command fa-primary" aria-expanded={showTypes} onClick={()=>setShowTypes(v=>!v)}>{l("Document types","Tipi di documento")}</button>
    {access.supplierFinance&&<Link className="fa-command" to="/administration/supplier-schedule">{l("Supplier payment schedule","Scadenzario fornitori")}</Link>}
   </WindowHeader>}
  <div className={"adm-window-content"+(showTypes?" adm-window-with-types":"")}>
   {showTypes&&<aside className="adm-doc-types" aria-label={l("Document types","Tipi di documento")}>
    {documentGroups.map(group=><section key={group.en} className="fa-panel"><h2>{l(group.en,group.it)}</h2>{group.items.filter(item=>navbar||item[0]!=="purchase_order").map(([key,en,it])=><button key={key} type="button" disabled={!canType(key)} aria-current={type===key?"page":undefined} onClick={()=>selectType(key,navbar&&isFiscalKind(key)&&!unified.accounting)}>{l(en,it)}</button>)}</section>)}
   </aside>}
   <div className="adm-window-main" key={type+":"+canonicalFiscal+":"+sequence}>
    {navbar&&isFiscalKind(type)&&unified.accounting&&unified.fiscal&&<div className="adm-window-commands adm-fiscal-modes" aria-label={l("Sales document views","Viste documenti di vendita")}><button type="button" className={"fa-command"+(canonicalFiscal?" fa-primary":"")} onClick={()=>selectType(type,true)}>{l("Internal fiscal records","Documenti fiscali interni")}</button><button type="button" className={"fa-command"+(!canonicalFiscal?" fa-primary":"")} onClick={()=>selectType(type,false)}>{l("External register","Registro esterno")}</button></div>}
    {!canType(type,canonicalFiscal)?<p role="alert">{t("admin.noAccess")}</p>:type==="incoming_ddt"?<SupplierDeliveries deliveryId={identifier(params.get("delivery"))} onOpenInvoice={links.openInvoice} onCreateInvoice={links.createInvoice} documentMode={navbar} startNew={startNew}/>:
     type==="purchase_order"?<PurchaseOrders documentMode/>:
     type==="purchase_invoice"?<SupplierInvoices invoiceId={identifier(params.get("invoice"))} deliveryId={identifier(params.get("delivery"))} supplierId={identifier(params.get("supplier"))} onOpenDelivery={links.openDelivery} onOpenSchedule={links.openSchedule} documentMode={navbar} startNew={startNew}/>:
     type==="purchase_credit_note"?<PurchaseCreditNotes invoiceId={identifier(params.get("invoice"))} creditId={identifier(params.get("credit"))} onOpenInvoice={links.openInvoice} documentMode={navbar} startNew={startNew}/>:
     canonicalFiscal&&isFiscalKind(type)?<FiscalDocuments businessMode documentKind={type}/>:
     <BusinessDocumentRegister type={type==="templates"?"internal_document":type} documentId={identifier(params.get("document"))} templates={type==="templates"} documentMode={navbar} newDocument={startNew}/>}
   </div>
  </div>
  {navbar&&<Dialog open={chooser} onOpenChange={setChooser}><DialogContent className="adm-new-document-dialog"><DialogHeader><DialogTitle>{l("New Document","Nuovo documento")}</DialogTitle><DialogDescription>{l("Choose a document type. Each action opens the existing permitted workflow.","Scegli il tipo di documento. Ogni azione apre il flusso autorizzato esistente.")}</DialogDescription></DialogHeader><DialogBody><div className="crm-finance-desk adm-document-chooser">{chooserGroups.map(g=><section className="fa-panel" key={g.en}><h2>{l(g.en,g.it)}</h2><div className="adm-choice-list">{g.items.map(item=><button key={item.join(":")} type="button" className="fa-command" disabled={!unified.createType(item[0],isFiscalChoice(item))} onClick={()=>selectType(item[0],isFiscalChoice(item),true)}>{l(item[1],item[2])}</button>)}</div></section>)}</div></DialogBody></DialogContent></Dialog>}
 </section>;
}
export function AdministrationSupplierSchedule() {
  const { language,t }=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
  const access=useWindowAccess();const links=useWindowLinks();const [params]=useSearchParams();
  if(!access.supplierFinance) return <section className="crm-finance-desk"><h1>{t("admin.title")}</h1><p role="alert">{t("admin.noAccess")}</p></section>;
  return <section className="crm-finance-desk adm-window" aria-label={l("Supplier payment schedule","Scadenzario fornitori")}>
    <WindowHeader title={l("Administration / Supplier payment schedule","Amministrazione / Scadenzario fornitori")} back={links.safeBack} close="/administration">
      <Link className="fa-command" to="/administration/documents">{l("Documents","Documenti")}</Link>
    </WindowHeader>
    <div className="adm-window-content"><div className="adm-window-main"><SupplierSchedule invoiceId={identifier(params.get("invoice"))} onOpenInvoice={links.openInvoice}/></div></div>
  </section>;
}
export function WarehouseSupplierDeliveries() {
  const { language,t }=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
  const access=useWindowAccess();const links=useWindowLinks();const [params]=useSearchParams();
  if(!access.receive) return <section className="crm-finance-desk"><h1>{t("nav.inventory")}</h1><p role="alert">{t("admin.noAccess")}</p></section>;
  const denied=()=>{};
  return <section className="crm-finance-desk adm-window" aria-label={l("Warehouse incoming DDTs","DDT in entrata magazzino")}>
    <WindowHeader title={l("Warehouse / Incoming supplier DDT","Magazzino / DDT fornitore in entrata")} back={links.safeBack} close="/inventory/operations?section=orders&warehouseReceive=1"/>
    <div className="adm-window-content"><div className="adm-window-main"><SupplierDeliveries deliveryId={identifier(params.get("delivery"))} onOpenInvoice={access.accounting?links.openInvoice:denied} onCreateInvoice={access.accounting?links.createInvoice:denied} startNew={params.get("new")==="1"}/></div></div>
  </section>;
}
