import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import type { OpticalRecord } from "../../../../contracts/optical";
import type { Page, ResourcePage } from "../../../../contracts/customers";
import {
  formatWarehouseLensValue, isDecimalLensField, lensFields, lensFiltersFromRecord, prepareLensSearch,
  type LensFilterKey, type LensFilters, type LensMode, type LensUse,
} from "./warehouse-lens-search";
import "./warehouse-lens-search.css";

type LensRow = {
  id:number; name:string; sku:string; code:string|null;
  specifications: LensFilters & {photochromic?:string};
  available:number; availability:"in_stock"|"orderable"|"out_of_stock";
};
type CustomerChoice = { id:number; first_name:string; last_name:string };
const modeTitle = { ophthalmic_lenses:["Ophthalmic lenses","Lenti oftalmiche"], contact_lenses:["Contact lenses","Lenti a contatto"] } as const;
type Local = (en:string,it:string)=>string;
const kinds = {prescription:["Prescription","Ricetta"], optometry:["Optometry","Optometria"], contact_lens:["Contact lens record","Scheda LAC"]} as const;
type RecordKind = keyof typeof kinds;
const usageLabels: Record<LensUse, readonly [string,string]> = {
  distance:["Distance","Lontano"], intermediate:["Intermediate","Intermedio"], near:["Near","Vicino"], 
  progressive:["Progressive","Progressiva"], fitted:["Recorded lens","Lente registrata"], trial:["Trial lens","Lente provata"],
};

export default function WarehouseLensSearch() {
  const {user}=useSession();
  const {language}=useTranslation();
  const [params,setParams]=useSearchParams();
  const it=language==="it";
  const local:Local=(en,italian)=>it?italian:en;
  const mode:LensMode=params.get("category")==="contact_lenses"?"contact_lenses":"ophthalmic_lenses";
  const permitted=user?.permissions.includes("products.read")&&user.permissions.includes("stock.read");
  const clinical=!!(user?.permissions.includes("customers.read")&&user.permissions.includes("optical.read"));
  if (!permitted) return <p role="alert">{local("Product and stock access are required to search lens availability.","Per cercare le disponibilità servono i permessi di lettura prodotti e giacenze.")}</p>;
  return <section className="warehouse-lens">
    <header className="warehouse-lens-header">
      <div><h1>{local("Lens warehouse","Magazzino lenti")}</h1><p>{local("Search by prescription parameters and check availability in this store.","Cerca per gradazione e verifica cosa è disponibile in negozio.")}</p></div>
      <Link to={"/products?warehouse_category="+mode}>{local("Open product catalog","Apri catalogo prodotti")}</Link>
    </header>
    <nav aria-label={local("Lens warehouse type","Tipo di magazzino")}>
      {(Object.keys(modeTitle) as LensMode[]).map(category=>
        <button type="button" key={category} aria-pressed={mode===category} onClick={()=>setParams({category})}>{modeTitle[category][it?1:0]}</button>)}
    </nav>
    <LensModeWorkspace key={mode+":"+(user?.operator_context??user?.id)+":"+clinical} mode={mode} clinical={clinical} />
  </section>;
}

function LensModeWorkspace({mode,clinical}:{mode:LensMode;clinical:boolean}) {
  const {language,translateError}=useTranslation();
  const it=language==="it";
  const l:Local=(en,italian)=>it?italian:en;
  const [inputs,setInputs]=useState<LensFilters>({});
  const [applied,setApplied]=useState<LensFilters>({});
  const [invalid,setInvalid]=useState<LensFilterKey[]>([]);
  const [results,setResults]=useState<Page<LensRow>|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [picker,setPicker]=useState(false);
  const [eyeNote,setEyeNote]=useState("");
  const importedRecord=useRef(false);
  const request=useRef<AbortController|null>(null);
  const search=useCallback(async (query:LensFilters,page=1)=>{
    request.current?.abort();
    const next=new AbortController();
    request.current=next;
    setError("");
    setLoading(true);
    setResults(null);
    try{
      const data=await api.request<Page<LensRow>>("/warehouse/lenses/search",{
        method:"POST",signal:next.signal,body:JSON.stringify({category:mode,page,...query}),
      });
      if(!next.signal.aborted)setResults(data);
    }catch(cause){
      if(!next.signal.aborted)setError(cause instanceof Error?cause.message:"Unable to search lenses.");
    }finally{
      if(!next.signal.aborted)setLoading(false);
    }
  },[mode]);
  useEffect(()=>{void search({});return()=>request.current?.abort();},[search]);
  const submit=(event:FormEvent)=>{
    event.preventDefault();
    const checked=prepareLensSearch(inputs);
    setInvalid(checked.invalid);
    if(checked.invalid.length){
      request.current?.abort();setLoading(false);setResults(null);setError("");
      return;
    }
    setApplied(checked.filters);
    void search(checked.filters);
  };
  const clear=(event:FormEvent)=>{
    event.preventDefault();
    setInputs({});setApplied({});setInvalid([]);setEyeNote("");importedRecord.current=false;
    void search({});
  };
  function clearRecordSearch() {
    if (!importedRecord.current) return;
    importedRecord.current=false;
    setEyeNote("");setInputs({});setApplied({});setInvalid([]);
    void search({});
  }
  function useRecord(values:LensFilters,eye:"od"|"os") {
    importedRecord.current=true;
    setInputs(values);
    setApplied(values);setInvalid([]);
    setEyeNote(eye==="od"?l("Right eye (OD) values loaded.","Valori OD caricati."):l("Left eye (OS) values loaded.","Valori OS caricati."));
    void search(values);
  }
  return <>
    <section className="warehouse-lens-card" aria-labelledby="warehouse-lens-filters-title">
      <div className="warehouse-lens-top"><h2 id="warehouse-lens-filters-title">{l("Search lenses","Cerca lenti")}</h2>
        {clinical&&<button type="button" aria-expanded={picker} aria-controls="warehouse-lens-prescription" onClick={()=>{if(!picker)clearRecordSearch();setPicker(!picker);}}>{l("Select from prescription","Scegli da ricetta")}</button>}
      </div>
      {clinical&&picker&&<PrescriptionPicker mode={mode} onChoose={useRecord} onInvalidate={clearRecordSearch}/>}
      <form onSubmit={submit} onReset={clear}>
        <div className="warehouse-lens-fields">
          {lensFields[mode].map(field=>{
            const current=inputs[field.key]??"";
            const options=field.options;
            const currentOption=options?.find(([key,en,italian])=>[key,en.toLowerCase(),italian.toLowerCase()].includes(current.toLowerCase()));
            const update=(value:string)=>{
              setEyeNote("");
              setInputs(old=>({...old,name:undefined,model:undefined,brand:undefined,[field.key]:value}));
            };
            return <label key={field.key}>{field.label[it?1:0]}
              {options?<select value={currentOption?.[0]??current} onChange={e=>update(e.target.value)}>
                <option value="">{l("Any","Tutti")}</option>
                {current&&!currentOption&&<option value={current}>{current}</option>}
                {options.map(([id,en,italian])=><option key={id} value={id}>{l(en,italian)}</option>)}
              </select>:<input value={current} maxLength={field.key==="code"?150:15} placeholder={it?field.placeholder?.replace(".",","):field.placeholder}
                inputMode={field.key==="axis"||field.key==="lenses_per_box"?"numeric":isDecimalLensField(field.key)?"decimal":"text"}
                aria-invalid={invalid.includes(field.key)||undefined} onChange={e=>update(e.target.value)}/>}
            </label>;
          })}
        </div>
        {(inputs.name||inputs.model||inputs.brand)&&<p className="warehouse-lens-hint">{l("Recorded lens item:","Articolo registrato:")} {[inputs.brand,inputs.name||inputs.model].filter(Boolean).join(" · ")}</p>}
        <p className="warehouse-lens-hint">{mode==="ophthalmic_lenses"
          ? l("Stock lenses cut to shape may have no fixed axis. An axis recorded on a stock variant must match the search.", "Nelle lenti da sagomare l’asse non è fisso. Se la variante ha un asse registrato, deve coincidere con la ricerca.")
          : l("For toric lenses, search by sphere, cylinder and axis. Replacement frequency combines with lens geometry.", "Per le toriche cerca sfera, cilindro e asse. Il ricambio si combina con la geometria.")}</p>
        <div className="warehouse-lens-actions"><button className="primary" type="submit">{l("Search warehouse","Cerca in magazzino")}</button>
          <button type="reset">{l("Reset filters","Azzera filtri")}</button></div>
        {eyeNote&&<p role="status" className="warehouse-lens-hint">{eyeNote}</p>}
      </form>
    </section>
    <section className="warehouse-lens-card" aria-labelledby="warehouse-lens-results-title" aria-busy={loading}>
      <div className="warehouse-lens-top"><h2 id="warehouse-lens-results-title">{l("Results","Risultati")}</h2>
        <small aria-live="polite">{results?results.total+" "+l(results.total===1?"variant":"variants",results.total===1?"variante":"varianti"):""}</small></div>
      {invalid.length>0&&<p role="alert">{l("Check the highlighted numeric fields. Axis must be a whole number from 0° to 180°.","Controlla i valori numerici evidenziati. L’asse deve essere intero da 0° a 180°.")}</p>}
      {error&&<p role="alert">{translateError(error)}</p>}
      {loading&&<p role="status" className="warehouse-lens-hint">{l("Searching the warehouse…","Ricerca in magazzino…")}</p>}
      {results?.data.length===0&&<p className="warehouse-lens-hint">{l("No variants match these filters.","Nessuna variante corrisponde ai parametri inseriti.")}</p>}
      {!!results?.data.length&&<div className="warehouse-lens-results">
        {results.data.map(row=><LensResult key={row.id} row={row} mode={mode} it={it} l={l}/>)}
      </div>}
      {!!results&&results.last_page>1&&<div className="warehouse-lens-actions">
        <button type="button" disabled={results.current_page<2} onClick={()=>void search(applied,results.current_page-1)}>{l("Previous","Indietro")}</button>
        <span>{results.current_page} / {results.last_page}</span>
        <button type="button" disabled={results.current_page>=results.last_page} onClick={()=>void search(applied,results.current_page+1)}>{l("Next","Avanti")}</button>
      </div>}
    </section>
    <details className="warehouse-lens-card">
      <summary>{l("How prescriptions and warehouse stock are connected","Collegamenti con schede e magazzino")}</summary>
      <ul>
        <li>{l("The picker copies recorded values only. Search results do not recommend a lens or change a clinical record.","La selezione copia solo i valori registrati. I risultati non suggeriscono una lente e non modificano la scheda clinica.")}</li>
        <li>{l("Available stock excludes reserved quantities. Open a product for stock movements and applicable batch details.","La disponibilità esclude le quantità riservate. Apri un prodotto per movimenti e lotti, se applicabili.")}</li>
        <li>{l("Orderable means the variant is listed in a current supplier catalogue, not that the supplier has stock.","Ordinabile significa che la variante è a listino fornitore, non che il fornitore abbia disponibilità.")}</li>
      </ul>
    </details>
  </>;
}

function LensResult({row,mode,it,l}:{row:LensRow;mode:LensMode;it:boolean;l:Local}) {
  const d=row.specifications;
  const describe=(key:LensFilterKey,label?:string)=>{
    const v=d[key];
    return v==null||v===""?null:[label,formatWarehouseLensValue(key,v,it)].filter(Boolean).join(" ");
  };
  const power=[describe("sphere",l("SPH","SF")),describe("cylinder",l("CYL","CIL")),describe("axis",l("Axis","Asse"))].filter(Boolean).join(" · ");
  const opt=mode==="ophthalmic_lenses";
  const specs=opt
    ?[describe("lens_type"),describe("refractive_index",l("Index","Indice")),describe("coatings"),d.photochromic,describe("addition","ADD")]
    :[describe("replacement_frequency"),describe("geometry"),describe("lenses_per_box",l("Pack","Confezione")),describe("addition_grade","ADD")];
  const stock=row.availability==="in_stock"?row.available+" "+(opt?l("lenses in stock","lenti in stock"):l("packs in stock","confezioni in stock"))
    :row.availability==="orderable"?l("Orderable","Ordinabile"):l("Out of stock","Esaurito");
  return <article className="warehouse-lens-result">
    <div><Link to={"/products/"+row.id}>{row.name}</Link><small>{[row.sku,row.code,...specs].filter(Boolean).join(" · ")}</small></div>
    <div>{power||"—"}{!opt&&<small>{[describe("base_curve","BC"),describe("diameter","DIA")].filter(Boolean).join(" · ")}</small>}</div>
    <span className={"warehouse-lens-badge "+row.availability}>{stock}</span>
  </article>;
}

function PrescriptionPicker({mode,onChoose,onInvalidate}:{mode:LensMode;onChoose:(filters:LensFilters,eye:"od"|"os")=>void;onInvalidate:()=>void}) {
  const {language,translateError}=useTranslation();
  const l:Local=(en,it)=>language==="it"?it:en;
  const isOpt=mode==="ophthalmic_lenses";
  const [typed,setTyped]=useState("");
  const [term,setTerm]=useState("");
  const [customer,setCustomer]=useState("");
  const [customerPage,setCustomerPage]=useState(1);
  const [kind,setKind]=useState<RecordKind>(isOpt?"prescription":"contact_lens");
  const [recordId,setRecordId]=useState("");
  const [recordPage,setRecordPage]=useState(1);
  const [use,setUse]=useState<LensUse>(isOpt?"distance":"fitted");
  const customers=useApiResource<ResourcePage<CustomerChoice>>(term?"/customers?"+new URLSearchParams({search:term,per_page:"20",page:String(customerPage)}):null);
  const records=useApiResource<Page<OpticalRecord>>(customer?"/customers/"+customer+"/optical?"+new URLSearchParams({kind,status:"finalized",page:String(recordPage)}):null);
  const currentRecords=records.data?.data.filter(record=>record.amendment?.status!=="finalized")??[];
  const selected=currentRecords.find(record=>String(record.id)===recordId);
  const choices:LensUse[]=isOpt ? (selected?.data.prescription_type==="progressive"?["distance","intermediate","near","progressive"]:["distance","intermediate","near"]) : ["fitted","trial"];
  const activeUse=choices.includes(use)?use:choices[0];
  const right=selected?lensFiltersFromRecord(selected,mode,activeUse,"od"):null;
  const left=selected?lensFiltersFromRecord(selected,mode,activeUse,"os"):null;
  function findCustomer(){
    onInvalidate();
    setCustomer("");setCustomerPage(1);setRecordId("");setRecordPage(1);setTerm(typed.trim());
  }
  return <div className="warehouse-lens-prescription" id="warehouse-lens-prescription">
    <p>{l("Choose a customer and a finalized record. Only the selected eye’s recorded lens values are used.","Scegli un cliente e una scheda finalizzata. Si usano solo i valori registrati per l’occhio selezionato.")}</p>
    <div className="warehouse-lens-fields">
      <label>{l("Find customer","Cerca cliente")}<input maxLength={150} value={typed} onChange={e=>setTyped(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();findCustomer();}}}/></label>
      <button type="button" disabled={!typed.trim()} onClick={findCustomer}>{l("Search customers","Cerca clienti")}</button>
      {!!customers.data?.data.length&&<label>{l("Customer","Cliente")}<select value={customer} onChange={e=>{onInvalidate();setCustomer(e.target.value);setRecordId("");setRecordPage(1);}}>
        <option value="">{l("Select customer","Seleziona un cliente")}</option>
        {customers.data.data.map(c=><option value={c.id} key={c.id}>{c.first_name+" "+c.last_name+" (#"+c.id+")"}</option>)}
      </select></label>}
      {customer&&isOpt&&<label>{l("Record type","Tipo scheda")}<select value={kind} onChange={e=>{onInvalidate();setKind(e.target.value as RecordKind);setRecordId("");setRecordPage(1);}}>
        <option value="prescription">{l(...kinds.prescription)}</option><option value="optometry">{l(...kinds.optometry)}</option>
      </select></label>}
      {!!currentRecords.length&&<label>{l("Finalized record","Scheda finalizzata")}<select value={recordId} onChange={e=>{onInvalidate();setRecordId(e.target.value);setUse(isOpt?"distance":"fitted");}}>
        <option value="">{l("Select record","Seleziona scheda")}</option>
        {currentRecords.map(record=><option value={record.id} key={record.id}>{record.recorded_on+" · #"+record.id}</option>)}
      </select></label>}
      {selected&&<label>{l("Values to use","Valori da usare")}<select value={activeUse} onChange={e=>{onInvalidate();setUse(e.target.value as LensUse);}}>
        {choices.map(choice=><option value={choice} key={choice}>{l(...usageLabels[choice])}</option>)}
      </select></label>}
    </div>
    {(customers.loading||records.loading)&&<p role="status">{l("Loading…","Caricamento…")}</p>}
    {(customers.error||records.error)&&<p role="alert">{translateError(customers.error||records.error)}</p>}
    {customers.data?.data.length===0&&<p>{l("No matching customers.","Nessun cliente corrispondente.")}</p>}
    {records.data&&currentRecords.length===0&&<p>{l("No finalized records of this type.","Nessuna scheda finalizzata di questo tipo.")}</p>}
    <PickerPages data={customers.data?.meta??null} label={l("Customer pages","Pagine clienti")} move={page=>{onInvalidate();setCustomer("");setRecordId("");setRecordPage(1);setCustomerPage(page);}} l={l}/>
    <PickerPages data={records.data} label={l("Record pages","Pagine schede")} move={page=>{onInvalidate();setRecordId("");setRecordPage(page);}} l={l}/>
    {selected&&<><div className="warehouse-lens-actions">
      <button type="button" disabled={!right} onClick={()=>right&&onChoose(right,"od")}>{l("Search OD · Right","Cerca OD · Destro")}</button>
      <button type="button" disabled={!left} onClick={()=>left&&onChoose(left,"os")}>{l("Search OS · Left","Cerca OS · Sinistro")}</button>
    </div>{(!right||!left)&&<p className="warehouse-lens-hint">{l("An eye without saved search values cannot be searched from this record.","Un occhio senza valori registrati non può essere cercato da questa scheda.")}</p>}</>}
  </div>;
}

function PickerPages({data,label,move,l}:{data:{current_page:number;last_page:number}|null;label:string;move:(page:number)=>void;l:Local}) {
  if(!data||data.last_page<2)return null;
  return <div className="warehouse-lens-actions" aria-label={label}>
    <button type="button" disabled={data.current_page<2} onClick={()=>move(data.current_page-1)}>{l("Previous","Indietro")}</button>
    <span>{data.current_page} / {data.last_page}</span>
    <button type="button" disabled={data.current_page>=data.last_page} onClick={()=>move(data.current_page+1)}>{l("Next","Avanti")}</button>
  </div>;
}
