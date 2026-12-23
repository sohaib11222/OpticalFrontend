import {shopCalendarToday} from "@/lib/shop-calendar-date";
import { useRef,useState } from "react";
import { api,useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogBody,DialogFooter } from "@/components/ui/dialog";
import type { Page } from "../../../../contracts/customers";
type Advance={id:number;amount_minor:number;allocated_minor:number;available_minor:number;currency:string;price_decimals:number;paid_on:string;method:string;settlement_channel:string;reference?:string|null;status:string;version:number};
const path="/administration/supplier-advances";
export default function SupplierDeliveryAdvance({id,currency,decimals,canRecord,onChange}:{id:number;currency:string;decimals:number;canRecord:boolean;onChange:()=>void}){
 const {language,translateError,formatDate}=useTranslation();const {user}=useSession();
 const l=(en:string,it:string)=>language==="it"?it:en;
 const authorized=!!user?.permissions.includes("financial.accounting")&&!!user.permissions.includes("financial.cost")&&!!user.permissions.includes("accounting.read");
 const write=authorized&&(!!user?.permissions.includes("accounting.post")||(!user?.role?.startsWith("operator_")&&!!user?.permissions.includes("accounting.write")));
 const list=useApiResource<Page<Advance>>(authorized?path+"?delivery_id="+id:null);
 const [open,setOpen]=useState(false),[reverse,setReverse]=useState<Advance|null>(null);
 const [amount,setAmount]=useState(""),[paidOn,setPaidOn]=useState(""),[reference,setReference]=useState(""),[channel,setChannel]=useState("cash"),[reason,setReason]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false),key=useRef("");
 const money=(minor:number,c:string,d:number)=>new Intl.NumberFormat(language==="it"?"it-IT":"en-GB",{style:"currency",currency:c}).format(minor/10**d);
 const start=(a?:Advance)=>{setReverse(a??null);setAmount("");setPaidOn(shopCalendarToday(user?.shop?.timezone));setReference("");setChannel("cash");setReason("");setError("");key.current=crypto.randomUUID();setOpen(true)};
 const minor=Math.round(Number(amount)*10**decimals);
 const valid=/^\d+(\.\d+)?$/.test(amount)&&Number.isSafeInteger(minor)&&minor>0&&Math.abs(Number(amount)*10**decimals-minor)<1e-6;
 async function save(){if(lock.current||!write||!paidOn||(!reverse&&!valid)||(reverse&&!reason.trim()))return;lock.current=true;setBusy(true);setError("");try{if(reverse){await api.post(path+"/"+reverse.id+"/reverse",{version:reverse.version,creation_key:key.current,paid_on:paidOn,reason:reason.trim()})}else{await api.post(path,{delivery_id:id,amount_minor:minor,method:"cash_on_delivery",settlement_channel:channel,paid_on:paidOn,reference:reference.trim()||null,creation_key:key.current})}setOpen(false);list.reload();onChange()}catch(e){setError(e instanceof Error?translateError(e.message):l("Payment request failed","Pagamento non riuscito"))}finally{lock.current=false;setBusy(false)}}
 if(!authorized)return null;
 return <section className="fa-panel"><h2>{l("Cash on delivery payments","Pagamenti in contrassegno")}</h2>
 {list.error&&<p role="alert" className="fa-error">{translateError(list.error)} <button type="button" className="fa-command" onClick={list.reload}>{l("Retry","Riprova")}</button></p>}
 {list.loading&&<p role="status" className="fa-message">{l("Loading payments…","Caricamento pagamenti…")}</p>}
 <div className="fa-table-scroll"><table><thead><tr><th>{l("Payment date","Data pagamento")}</th><th>{l("Channel","Canale")}</th><th>{l("Reference","Riferimento")}</th><th>{l("Amount","Importo")}</th><th>{l("Allocated","Allocato")}</th><th>{l("Available","Disponibile")}</th><th>{l("Status","Stato")}</th><th>{l("Action","Azione")}</th></tr></thead><tbody>{list.data?.data.map(a=><tr key={a.id}><td>{formatDate(a.paid_on)}</td><td>{({cash:l("Cash","Contanti"),card:l("Card","Carta"),bank_transfer:l("Bank transfer","Bonifico"),other:l("Other","Altro")}[a.settlement_channel]??a.settlement_channel)}</td><td>{a.reference||"-"}</td><td>{money(a.amount_minor,a.currency,a.price_decimals)}</td><td>{money(a.allocated_minor,a.currency,a.price_decimals)}</td><td>{money(a.available_minor,a.currency,a.price_decimals)}</td><td>{a.status==="reversed"?l("Reversed","Stornato"):l("Recorded","Registrato")}</td><td>{write&&a.status==="available"&&a.allocated_minor===0&&<button type="button" className="fa-command" onClick={()=>start(a)}>{l("Reverse","Storna")}</button>}</td></tr>)}</tbody></table></div>
 {write&&canRecord&&<div className="ddt-actions"><button type="button" className="fa-command fa-primary" onClick={()=>start()}>{l("Record cash on delivery","Registra contrassegno")}</button></div>}
 <Dialog open={open} onOpenChange={v=>{if(!v&&!lock.current)setOpen(false)}}><DialogContent className="ddt-modal"><DialogHeader><DialogTitle>{reverse?l("Reverse advance","Storna anticipo"):l("Record cash on delivery","Registra contrassegno")}</DialogTitle><DialogDescription>{reverse?l("Record a compensating cash movement. The original record remains in history.","Registra il movimento compensativo. Il movimento originale rimane nello storico."):l("Record the actual amount paid when goods arrived. It will be allocated to the invoice without posting a second cash movement.","Registra l’importo realmente pagato alla consegna. Verrà allocato alla fattura senza un secondo movimento di cassa.")}</DialogDescription></DialogHeader><DialogBody className="crm-finance-desk">
 <fieldset disabled={busy} className="ddt-fieldset">
 {!reverse&&<><label className="fa-field"><span>{l("Amount","Importo")} ({currency})</span><input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="fa-field"><span>{l("Actual settlement channel","Canale effettivo di pagamento")}</span><select value={channel} onChange={e=>setChannel(e.target.value)}><option value="cash">{l("Cash","Contanti")}</option><option value="card">{l("Card","Carta")}</option><option value="bank_transfer">{l("Bank transfer","Bonifico")}</option><option value="other">{l("Other","Altro")}</option></select></label><label className="fa-field"><span>{l("Reference","Riferimento")}</span><input value={reference} maxLength={120} onChange={e=>setReference(e.target.value)}/></label></>}
 <label className="fa-field"><span>{l("Actual payment date","Data pagamento effettiva")}</span><input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)}/></label>
 {reverse&&<label className="fa-field"><span>{l("Reason","Motivo")}</span><textarea value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 {error&&<p role="alert" className="fa-error">{error}</p>}</fieldset></DialogBody><DialogFooter><button className="fa-command" type="button" disabled={busy} onClick={()=>setOpen(false)}>{l("Cancel","Annulla")}</button><button className="fa-command fa-primary" type="button" disabled={busy||!paidOn||(reverse?!reason.trim():!valid)} onClick={()=>void save()}>{busy?l("Saving…","Salvataggio…"):reverse?l("Confirm reversal","Conferma storno"):l("Record payment","Registra pagamento")}</button></DialogFooter></DialogContent></Dialog></section>
}

