import { useEffect,useRef,useState } from "react";
import { useNavigate } from "react-router-dom";
import { api,useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogBody,DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Page } from "../../../../contracts/customers";
import type { WarehouseProduct } from "./warehouse-product";
import { warehouseLookupTerm,warehouseLookupMatches,warehouseRecordUrl } from "./warehouse-record";
import "./warehouse-product-record.css";

export default function WarehouseBarcodeLookup({open,onClose}:{open:boolean;onClose:()=>void}) {
  const {user}=useSession(),{language,translateError}=useTranslation(), go=useNavigate();
  const l=(en:string,it:string)=>language==="it"?it:en;
  const [value,setValue]=useState(""),[busy,setBusy]=useState(false),[warning,setWarning]=useState("");
  const scan=useRef<HTMLInputElement>(null), active=useRef<AbortController|null>(null);
  useEffect(()=>{if(open){setValue("");setWarning("");setBusy(false);} else {active.current?.abort();active.current=null;} return ()=>{active.current?.abort();active.current=null;}},[open]);
  async function lookup(){
    if(active.current||!user?.permissions.includes("products.read"))return;
    const term=warehouseLookupTerm(value);
    if(!term){setWarning(l("Enter a valid barcode or product code.","Inserisci un codice a barre o articolo valido."));return;}
    const controller=new AbortController();active.current=controller;setBusy(true);setWarning("");
    try {
      // Search existing tenant catalog and inspect all pages before declaring a unique match.
      const candidates:WarehouseProduct[]=[];
      let page=1,last=1;
      do {
        const result=await api.request<Page<WarehouseProduct>>("/products?"+new URLSearchParams({search:term,page:String(page),per_page:"100"}),{signal:controller.signal});
        candidates.push(...warehouseLookupMatches(value,result.data));
        last=result.last_page;page++;
        if(page>101&&page<=last)throw new Error(l("Too many results. Search for the complete barcode.","Troppi risultati. Cerca il codice completo."));
      }while(page<=last&&!controller.signal.aborted);
      if(controller.signal.aborted)return;
      const matches=warehouseLookupMatches(value,candidates);
      if(matches.length===1){onClose();go(warehouseRecordUrl(matches[0].id));}
      else setWarning(matches.length ? l("More than one product has this code. Search in the catalog instead.","Più prodotti hanno questo codice. Cerca nel catalogo.") : l("Product not found in the warehouse catalog.","Articolo non trovato nel catalogo di magazzino."));
    }catch(e){if(!controller.signal.aborted)setWarning(e instanceof Error?translateError(e.message):l("Unable to search the warehouse.","Impossibile cercare nel magazzino."));}
    finally{if(active.current===controller){active.current=null;setBusy(false);requestAnimationFrame(()=>{scan.current?.focus();scan.current?.select();});}}
  }
  return <Dialog open={open} onOpenChange={v=>{if(!v)onClose();}}>
    <DialogContent className="warehouse-record-lookup" onOpenAutoFocus={e=>{e.preventDefault();scan.current?.focus();}}>
      <DialogHeader><DialogTitle>{l("Search by barcode","Ricerca per codice a barre")}</DialogTitle><DialogDescription>{l("Scan or type the complete product barcode.","Scansiona o digita il codice completo.")}</DialogDescription></DialogHeader>
      <form onSubmit={e=>{e.preventDefault();void lookup();}}>
        <DialogBody><label className="warehouse-record-field"><span>{l("Barcode / product code","Codice a barre / articolo")}</span><input ref={scan} autoComplete="off" value={value} maxLength={100} disabled={busy} onChange={e=>{setValue(e.target.value);setWarning("");}}/></label>
          {warning&&<p role="alert" className="warehouse-record-warning">{warning}</p>}
        </DialogBody>
        <DialogFooter><Button type="submit" disabled={busy||!value.trim()}>{busy?l("Searching…","Ricerca…"):l("Search","Ricerca")}</Button><Button type="button" variant="outline" onClick={onClose}>{l("Cancel","Annulla")}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
