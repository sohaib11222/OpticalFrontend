import { CrmLoading } from "@/components/ui/crm-loading";
import { useEffect, useId, useRef, useState, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ArrowRightCircle, Barcode, Binoculars } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { OpticalRecord } from "../../../../contracts/optical";
import { lensTransfer, type LensFields, type LensWorkspace } from "@/lib/contact-lens-workspace";
import ContactLensPrototypeTabs from "./ContactLensPrototypeTabs";
import "./contact-lens-workbench.css";

const enTabs = ["Preliminaries", "Trials", "Lenses", "Checks", "Conformity", "Supplies"];
const itTabs = ["Preliminari", "Prove", "Lenti", "Controlli", "Conformità", "Forniture"];
const types = ["Morbida","Morbida torica","Multifocale","Rigida gas permeabile","Sclerale","Altra"];
const typesEn = ["Soft","Toric soft","Multifocal","Rigid gas permeable","Scleral","Other"];
const durations = ["Giornaliera","Quindicinale","Mensile","Trimestrale","Annuale","Su misura"];
const durationsEn = ["Daily","Fortnightly","Monthly","Quarterly","Annual","Custom"];
const trialsKeys = ["rxs","rxc","rxa","rxadd","rxpris","rxbase","rb1","rb2","diam","zo","flangia","varie","s","c","a","add","tipo","barcode","marca","prodotto","durata","note","visnat","viscorr"];

type Eye = "dx" | "sx";
type Item = {id:number;name:string;barcode:string|null;sku:string;brand:string;material?:string|null;color?:string|null;supplier?:{name:string}|null;price_minor:number;price_decimals:number};
type Selection = {eye:Eye;prefix:"pro"|"len"|"for";barcode:boolean};

function Catalog({selection, initial, it, open, onClose, onSelect}:{
  selection:Selection; initial:string;it:boolean;open:boolean;onClose:()=>void;onSelect:(item:Item)=>void;
}) {
  const origin = useRef(document.activeElement);
  const title = it ? "Ricerca catalogo" : "Catalog lookup";
  const searchId = useId();
  const [search,setSearch] = useState(initial);
  const [query,setQuery] = useState(initial);
  useEffect(()=>{const id = window.setTimeout(()=>setQuery(search.trim()),250);return ()=>window.clearTimeout(id);},[search]);
  const data=useApiResource<Page<Item>>(open ? "/products?"+new URLSearchParams({search:query,status:"active",per_page:"20"}) : null);
  const items=selection.barcode && query ? data.data?.data.filter(x=>x.barcode===query) : data.data?.data;
  return <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}>
    <DialogContent className="cl-catalog max-w-xl max-h-[85dvh] overflow-y-auto"
      onCloseAutoFocus={event => { if (origin.current instanceof HTMLElement && origin.current.isConnected) { event.preventDefault(); origin.current.focus(); } }}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">{it ? "Seleziona un prodotto attivo" : "Select an active product"}</DialogDescription></DialogHeader>
      <DialogBody>
        <Label htmlFor={searchId}>{selection.barcode ? "Barcode" : it?"Prodotto, SKU o marchio":"Product, SKU or brand"}</Label>
        <Input id={searchId} autoFocus value={search} maxLength={150} onChange={event=>setSearch(event.target.value)} />
        {data.error && <p role="alert">{it?"Catalogo non disponibile.":"Catalog unavailable."}</p>}
        {data.loading && <CrmLoading label={it?"Ricerca.":"Searching."} />}
        <div className="cl-catalog-results">{!data.loading && items?.map(item=><Button type="button" variant="outline" key={item.id}
          onClick={()=>onSelect(item)}>{[item.name,item.brand,item.barcode||item.sku].filter(Boolean).join(" · ")}</Button>)}</div>
        {!data.loading && !data.error && !items?.length && <p>{it?"Nessun risultato":"No matches"}</p>}
      </DialogBody>
      <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{it?"Annulla":"Cancel"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

export default function ContactLensWorkbench({customerId,model,onChange,tab,onTab,editing,controls,operator,date,onDocuments}:{
  customerId:number; model:LensWorkspace|null; onChange:Dispatch<SetStateAction<LensWorkspace|null>>;
  tab:number; onTab:(tab:number)=>void; editing:boolean; controls:ReactNode;operator:ReactNode;date:ReactNode;onDocuments?:()=>void;
}) {
  const {language,t}=useTranslation();
  const {user}=useSession();
  const it=language==="it";
  const [status,notify]=useState("");
  const [copyingRx,setCopyingRx]=useState(false);
  const fetchController=useRef<AbortController|null>(null);
  useEffect(()=>()=>fetchController.current?.abort(),[]);
  const [lookup,setLookup]=useState<{ selection:Selection; open:boolean; key:number }|null>(null);
  const openLookup=(selection:Selection)=>setLookup(current=>({selection,open:true,key:(current?.key??0)+1}));
  const closeLookup=()=>setLookup(current=>current?{...current,open:false}:null);
  const [confirmation,setConfirmation]=useState<{ open:boolean; message:string; action:()=>void; origin:Element|null }|null>(null);
  const confirmAction=(message:string, action:()=>void)=>setConfirmation({open:true,message,action,origin:document.activeElement});
  const dismissConfirmation=()=>setConfirmation(current=>current?{...current,open:false}:null);
  const cancelButton=useRef<HTMLButtonElement>(null);
  const tabs=it?itTabs:enTabs;
  const uid=useId();
  const permitted=!!user?.permissions.includes("products.read");
  const fields=model?.fields??{};
  const editable=editing && !!model;
  const update=(patch:LensFields)=>{if(editable)onChange(current=>current?{...current,fields:{...current.fields,...patch}}:current);};
  const v=(key:string)=>String(fields[key]??"");
  const local=(en:string,italian:string)=>it?italian:en;
  const cls="crm-sheet-command";
  const field=(key:string,label:string,type="text",options?:string[],translations?:string[],extra="")=><label key={key} className={"cl-field "+extra}><span>{label}</span>
    {options ? <select disabled={!editable} value={v(key)} onChange={e=>update({[key]:e.target.value})}><option value=""></option>{v(key)&&!options.includes(v(key))&&<option value={v(key)}>{v(key)}</option>}{options.map((option,i)=><option key={option} value={option}>{it?option:translations?.[i]??option}</option>)}</select>
    :type==="textarea"?<textarea readOnly={!editable} maxLength={5000} value={v(key)} onChange={e=>update({[key]:e.target.value})}/>
    :<input readOnly={!editable} type={type} step={type==="number"?"any":undefined} maxLength={type==="text"?250:undefined} value={v(key)} onChange={e=>update({[key]:e.target.value})}/>}
  </label>;
  const grid=(n:number,...nodes:ReactNode[])=><div className="cl-grid" style={{"--n":n} as CSSProperties}>{nodes}</div>;
  const numberRow=(p:string,items:[string,string][])=>grid(items.length,...items.map(([key,label])=>field(p+"_"+key,label,"number")));
  const preliminary=(p:string)=><>
    {numberRow(p,[["r1","R1"],["r2","R2"],["r1mm","R1 mm"],["r2mm","R2 mm"],["media",local("Mean","Media")],["axr2","Ax R2"]])}
    {numberRow(p,[["pup",local("Pupil diam.","D. pupillare")],["cornea",local("Corneal diam.","D. corneale")],["palp",local("Lid aperture","Ap. palpebra")]])}
    {numberRow(p,[["but","BUT test"],["schirmer","Schirmer test"]])}
    {grid(1,field(p+"_problema",local("Vision problem","Problema visivo"),"select",["Miopia","Ipermetropia","Astigmatismo","Presbiopia","Altro"],["Myopia","Hyperopia","Astigmatism","Presbyopia","Other"]))}
    {field(p+"_note",local("Notes","Note"),"textarea",undefined,undefined,"cl-pre-notes")}
  </>;
  const trial=(eye:Eye)=>{
    const p="pro_"+eye;
    return <>
      {grid(6,...[["rxs",local("SPHERE","SFERA")],["rxc","CYL."],["rxa","AX"],["rxadd","ADD."],["rxpris",local("PRISM","PRIS.")]].map(([key,name])=>field(p+"_"+key,name,"number")),
        field(p+"_rxbase",local("BASE","BASE"),"select",["Interna","Esterna","Alta","Bassa"],["In","Out","Up","Down"]))}
      {grid(6,...[["rb1","R.B.1"],["rb2","R.B.2"],["diam","Diam."],["zo","Z.O."]].map(([key,name])=>field(p+"_"+key,name,"number")),field(p+"_flangia",local("Flange","Flangia")),field(p+"_varie",local("Other","Varie")))}
      {grid(5,...[["s",local("Sphere","Sfera")],["c",local("Cylinder","Cilindro")],["a",local("Axis","Asse")],["add","Add."]].map(([key,name])=>field(p+"_"+key,name,"number")),field(p+"_tipo",local("Lens type","Tipo lente"),"select",types,typesEn))}
      <div className="cl-barcode">
        <button type="button" className={cls} disabled={!editable||!permitted} aria-label={local("Catalog lookup","Ricerca catalogo")} onClick={()=>openLookup({eye,prefix:"pro",barcode:false})}><Binoculars/></button>
        <button type="button" className={cls} disabled={!editable||!permitted} aria-label={local("Barcode lookup","Ricerca codice a barre")} onClick={()=>openLookup({eye,prefix:"pro",barcode:true})}><Barcode/></button>
        {field(p+"_barcode",local("Barcode","Codice a barre"))}{field(p+"_marca",local("Brand","Marca"))}
      </div>
      {grid(2,field(p+"_prodotto",local("Product","Prodotto")),field(p+"_durata",local("Duration","Durata"),"select",durations,durationsEn))}
      <div className="cl-split">{field(p+"_note",local("Notes","Note"),"textarea")}<div><div className="cl-legend">{local("Visual acuity","Visus")}</div>{field(p+"_visnat",local("Nat.","Nat."))}{field(p+"_viscorr",local("Corr.","Corr."))}</div></div>
    </>;
  };
  const copy=()=>{
    const prefix=tab===0?"pre":"pro";
    const keys=Object.keys(fields).filter(k=>k.startsWith(prefix+"_dx_")).map(k=>k.slice(prefix.length+4));
    if (!editable || !keys.length) return;
    confirmAction(local("Copy right-eye values to the left eye? This replaces the fields being copied.","Copiare i valori dell'occhio destro nel sinistro? I campi copiati saranno sostituiti."),()=>{
      update(lensTransfer(fields,prefix+"_dx",prefix+"_sx",keys));
      notify(local("Copied right to left. Review before saving.","Valori copiati da DX a SX. Verificare prima di salvare."));
    });
  };
  const toDef=()=>{
    if (!editable) return;
    confirmAction(local("Transfer the trial data to definitive lenses?","Trasferire i dati della prova alle lenti definitive?"),()=>{
      update({...lensTransfer(fields,"pro_dx","len_dx",trialsKeys),...lensTransfer(fields,"pro_sx","len_sx",trialsKeys)});
      onTab(2);
      notify(local("Trial transferred. Review and save the definitive lenses.","Prova trasferita. Verificare e salvare le lenti definitive."));
    });
  };
  const loadRx=()=>{
    if (!editable || copyingRx) return;
    confirmAction(local("Fill empty Trials fields from this customer's latest finalized optometry?","Compilare i campi vuoti con le misure optometriche finalizzate più recenti?"),()=>void applyRx());
  };
  const applyRx=async ()=>{
    const controller = new AbortController();
    fetchController.current = controller;
    setCopyingRx(true);
    try{
      const r=await api.request<Page<OpticalRecord>>("/customers/"+customerId+"/optical?kind=optometry&status=finalized", {signal:controller.signal});
      const record=r.data[0];
      if(!record){notify(local("No finalized optometry record found.","Nessuna scheda optometrica finalizzata."));return;}
      const patch:LensFields={};
      for(const [side,eye] of [["dx","od"],["sx","os"]]) {
        for (const [suffix,tail] of Object.entries({rxs:"sphere",rxc:"cylinder",rxa:"axis",rxadd:"add",rxpris:"prism",rxbase:"base"})) {
          const x=record.data[eye+"_"+tail];
          if (x==null || x==="") continue;
          const bases:Record<string,string>={in:"Interna",out:"Esterna",up:"Alta",down:"Bassa"};
          if(suffix!=="rxbase" || bases[String(x)]) patch["pro_"+side+"_"+suffix]=suffix==="rxbase"?bases[String(x)]:String(x);
        }
      }
      if (controller.signal.aborted) return;
      onChange(current=>{
        if (!current) return current;
        const emptyOnly=Object.entries(patch).filter(([k])=>current.fields[k]==null || current.fields[k]==="");
        return {...current,fields:{...current.fields,...Object.fromEntries(emptyOnly)}};
      });
      notify(local("Optometry copied. Check the values before saving.","Optometria copiata. Controllare i valori prima di salvare."));
    }catch{if(!controller.signal.aborted)notify(local("Could not load optometry.","Impossibile caricare l’optometria."));}finally{if(!controller.signal.aborted)setCopyingRx(false);}
  };
  const applyProduct=(item:Item)=>{
    if(!lookup?.open)return;
    const {prefix,eye}=lookup.selection;
    const p=prefix+"_"+eye+"_";
    const patch:LensFields={[p+"barcode"]:item.barcode||"",[p+"marca"]:item.brand||"",[p+"prodotto"]:item.name};
    if(prefix==="len"){
      if(item.material)patch[p+"materiale"]=item.material;
      if(item.color)patch[p+"colore"]=item.color;
      if(item.supplier?.name)patch[p+"fornitore"]=item.supplier.name;
    }
    if(prefix==="for" && item.supplier?.name)patch[p+"fornitore"]=item.supplier.name;
    update(patch);
    closeLookup();
  };
  const focusedKeys=(event:React.KeyboardEvent<HTMLButtonElement>,i:number)=>{
    let next=i;
    if(event.key==="ArrowDown"||event.key==="ArrowRight")next=(i+1)%6;
    else if(event.key==="ArrowUp"||event.key==="ArrowLeft")next=(i+5)%6;
    else if(event.key==="Home")next=0;
    else if(event.key==="End")next=5;
    else return;
    event.preventDefault();onTab(next);document.getElementById(uid+"-tab-"+next)?.focus();
  };
  return <div className="cl-workspace" data-contact-tab={tab}>
    <aside className="cl-side">
      {controls}
      {operator}{date}
      {tab===0 && <button type="button" className={cls} disabled title={local("No Scout device integration is configured","Nessun collegamento Scout configurato")}>Scout</button>}
      {tab>1&&<div className="cl-context">{field("global_controllato",local("Checked by","Controllato da"))}{field("global_liquidi",local("Recommended solutions","Liquidi cons."))}{field("global_pross",local("Next check","Pross. controllo"),"date")}{field("global_scad",local("Contract expiry","Scad. contratto"),"date")}{field("global_dx",local("OD","DX"))}{field("global_sx",local("OS","SX"))}</div>}
    </aside>
    <section className="cl-page" role="tabpanel" id={uid+"-panel"} aria-labelledby={uid+"-tab-"+tab} aria-busy={copyingRx}>
      {tab<2 ? <>
        <div className="cl-pair">
          <section className="cl-eye" aria-label={local("Right eye","Occhio Destro")}><div className="cl-band">{local("Right eye","Occhio Destro")}</div>{tab===0?preliminary("pre_dx"):trial("dx")}</section>
          <button className={cls+" cl-copy"} aria-label={local("Copy right eye to left","Copia DX in SX")} type="button" disabled={!editable||copyingRx} onClick={copy}><ArrowRightCircle /></button>
          <section className="cl-eye" aria-label={local("Left eye","Occhio Sinistro")}><div className="cl-band">{local("Left eye","Occhio Sinistro")}</div>{tab===0?preliminary("pre_sx"):trial("sx")}</section>
        </div>
        {tab===1&&<div className="cl-footer"><button type="button" className={cls} disabled={!editable||copyingRx} onClick={toDef}>{local("Definitive","Definitiva")}</button><button type="button" className={cls} disabled={!editable||copyingRx} onClick={()=>void loadRx()}>{local("Load optometry","Carica optometria")}</button></div>}
      </> : model && <ContactLensPrototypeTabs tab={tab as 2|3|4|5} it={it} editing={editable} fields={fields} update={update}
        controls={model.controls} updateControls={next=>{if(editable)onChange(current=>current?{...current,controls:next}:current);}} goTo={onTab}
        canPrint={!!user?.permissions.includes("optical.print")}
        notify={notify} confirmAction={confirmAction} openDocuments={onDocuments} catalog={permitted?(eye,prefix)=>openLookup({eye,prefix,barcode:false}):undefined}/>}
      {!model&&<p role="alert">{local("This workspace version cannot be edited here. Existing data has not changed.","Questa versione non è modificabile qui. I dati non sono stati cambiati.")}</p>}
      {status&&<p role="status">{status}</p>}
      {confirmation && <Dialog open={confirmation.open} onOpenChange={open=>{if(!open)dismissConfirmation();}}>
        <DialogContent role="alertdialog" onOpenAutoFocus={event=>{event.preventDefault();cancelButton.current?.focus();}}
          onCloseAutoFocus={event=>{if(confirmation.origin instanceof HTMLElement && confirmation.origin.isConnected){event.preventDefault();confirmation.origin.focus();}}}>
          <DialogHeader><DialogTitle>{t("common.confirm")}</DialogTitle><DialogDescription>{confirmation.message}</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button type="button" ref={cancelButton} variant="outline" onClick={dismissConfirmation}>{t("common.cancel")}</Button>
            <Button type="button" onClick={()=>{if(confirmation.open){dismissConfirmation();confirmation.action();}}}>{t("common.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      {lookup&&<Catalog key={lookup.key} open={lookup.open} selection={lookup.selection} it={it} initial={v(lookup.selection.prefix+"_"+lookup.selection.eye+(lookup.selection.barcode?"_barcode":"_prodotto"))} onClose={closeLookup} onSelect={applyProduct}/>}
    </section>
    <nav className="cl-rail" role="tablist" aria-orientation="vertical" aria-label={t("optical.kind.contact_lens")}>{tabs.map((name,i)=><button
      type="button" key={i} role="tab" id={uid+"-tab-"+i} aria-selected={i===tab} aria-controls={uid+"-panel"}
      tabIndex={i===tab?0:-1} onKeyDown={event=>focusedKeys(event,i)} onClick={()=>{notify("");onTab(i);}}>{i+1} {name}</button>)}</nav>
  </div>;
}
