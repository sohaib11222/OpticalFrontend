import { useState, type ReactNode } from "react";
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
  const safeBack=typeof back==="string" && /^\/(administration\/(documents|supplier-schedule)|warehouse\/deliveries)(\?|$)/.test(back) ? back : undefined;
  return {
    openInvoice:(id:number)=>related("/administration/documents",{type:"purchase_invoice",invoice:String(id)}),
    openDelivery:(id:number)=>related("/administration/documents",{type:"incoming_ddt",delivery:String(id)}),
    createInvoice:(deliveryId:number,supplierId:number)=>related("/administration/documents",{type:"purchase_invoice",delivery:String(deliveryId),supplier:String(supplierId)}),
    openSchedule:(id?:number)=>related("/administration/supplier-schedule",id?{invoice:String(id)}:{}),
    safeBack,
  };
}
function WindowHeader({title,back,close,children}:{title:string;back?:string;close:string;children?:ReactNode}) {
  const { language }=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
  return <header className="adm-window-heading"><h1>{title}</h1><div className="adm-window-commands">{children}{back && <Link className="fa-command" to={back}>{l("Back to related record","Torna al documento collegato")}</Link>}<Link className="fa-command" to={close}>{l("Close","Chiudi")}</Link></div></header>;
}
export function AdministrationDocuments() {
  const { language,t }=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
  const access=useWindowAccess();const links=useWindowLinks();
  const [params,setParams]=useSearchParams();
  const requested=params.get("type")??"";
  const type=knownTypes.includes(requested as typeof knownTypes[number])?requested:access.accounting?"incoming_ddt":"retail_invoice";
  const [showTypes,setShowTypes]=useState(!requested || !purchaseTypes.has(type));
  if(!access.accounting) return <section className="crm-finance-desk"><h1>{t("admin.title")}</h1><p role="alert">{t("admin.noAccess")}</p></section>;
  const canType=(key:string)=>access.accounting && (!["purchase_invoice","purchase_credit_note"].includes(key)||access.supplierFinance) && (!["retail_invoice","wholesale_invoice","sales_credit_note","professional_receipt"].includes(key)||access.fiscal);
  const selectType=(key:string)=>{setParams({type:key});setShowTypes(!purchaseTypes.has(key));};
  return <section className="crm-finance-desk adm-window" aria-label={l("Administration documents","Documenti di amministrazione")}>
    <WindowHeader title={l("Administration / Documents","Amministrazione / Documenti")} back={links.safeBack} close="/administration">
      <button type="button" className="fa-command fa-primary" aria-expanded={showTypes} onClick={()=>setShowTypes(v=>!v)}>{l("Document types","Tipi di documento")}</button>
      {access.supplierFinance && <Link className="fa-command" to="/administration/supplier-schedule">{l("Supplier payment schedule","Scadenzario fornitori")}</Link>}
    </WindowHeader>
    <div className={"adm-window-content"+(showTypes?" adm-window-with-types":"")}>
      {showTypes && <aside className="adm-doc-types" aria-label={l("Document types","Tipi di documento")}>
        {documentGroups.map(group=><section key={group.en} className="fa-panel"><h2>{l(group.en,group.it)}</h2>{group.items.map(([key,en,it])=><button key={key} type="button" disabled={!canType(key)} aria-current={type===key?"page":undefined} onClick={()=>selectType(key)}>{l(en,it)}</button>)}</section>)}
      </aside>}
      <div className="adm-window-main" key={type}>
        {!canType(type) ? <p role="alert">{t("admin.noAccess")}</p> : type==="incoming_ddt" ? <SupplierDeliveries deliveryId={identifier(params.get("delivery"))} onOpenInvoice={links.openInvoice} onCreateInvoice={links.createInvoice} />
        : type==="purchase_invoice" ? <SupplierInvoices invoiceId={identifier(params.get("invoice"))} deliveryId={identifier(params.get("delivery"))} supplierId={identifier(params.get("supplier"))} onOpenDelivery={links.openDelivery} onOpenSchedule={links.openSchedule}/>
        : type==="purchase_credit_note" ? <PurchaseCreditNotes invoiceId={identifier(params.get("invoice"))} onOpenInvoice={links.openInvoice}/>
        : <BusinessDocumentRegister type={type==="templates"?"internal_document":type} documentId={identifier(params.get("document"))} templates={type==="templates"}/>}
      </div>
    </div>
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
    <div className="adm-window-content"><div className="adm-window-main"><SupplierDeliveries deliveryId={identifier(params.get("delivery"))} onOpenInvoice={access.accounting?links.openInvoice:denied} onCreateInvoice={access.accounting?links.createInvoice:denied}/></div></div>
  </section>;
}
