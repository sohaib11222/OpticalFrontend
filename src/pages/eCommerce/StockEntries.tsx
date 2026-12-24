import { useEffect,useRef,useState,type ReactNode } from "react";
import { Link,useSearchParams } from "react-router-dom";
import { api,useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { CrmLoading } from "@/components/ui/crm-loading";
import { Dialog,DialogContent,DialogBody,DialogFooter,DialogHeader,DialogTitle,DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import type { Page } from "../../../../contracts/customers";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import { ProductEditor } from "./AddProduct";
import { Paging } from "./catalog-shared";
import { readWarehouseCategory,warehouseCategories,warehouseCategoryLabel,warehouseFields,warehouseFieldLabel,type WarehouseCategory,type WarehouseProduct } from "./warehouse-product";
import { exactStockEntryMatch,validEntryQuantity } from "./stock-entry";
import { shopCalendarToday } from "@/lib/shop-calendar-date";
import "./stock-entries.css";
const PATH="/warehouse/stock-entries";
type Named={id:number;name:string;code?:string;is_default?:boolean};
type Source="manual"|"supplier_ddt"|"purchase_order";
type Product=Pick<WarehouseProduct,"id"|"name"|"sku"|"barcode"|"warehouse_category"|"warehouse_attributes"|"internal_code"|"internal_barcode"|"description"|"brand"|"model"|"color"|"material"|"status"> & {on_hand?:number;reserved?:number;available?:number};
type Line={id:number;product_id:number;product_name:string;product_sku:string;warehouse_category?:string|null;description?:string|null;quantity:number;returned_quantity:number;on_hand?:number;reserved?:number;available?:number;correctable_quantity?:number;stock_movement_id?:number|null};
type Entry={id:number;source:Source;source_id:number;operator_name?:string|null;number:string;entry_date:string;location_id?:number;location:Named;reason?:string|null;status:string;version:number;quantity_total:number;returned_quantity_total?:number;notes?:string|null;confirmed_at?:string|null;created_operator_name?:string|null;confirmed_operator_name?:string|null;lines?:Line[];stock_movements?:{id:number;kind:string;quantity_delta:number;created_at:string;reason?:string;actor_name?:string|null}[];corrections?:{id:number;reason:string;created_at:string;actor_name?:string|null}[]};
type Options={locations:Named[];products:Product[];exact_match_count:number};
type DraftLine={product_id:number;name:string;sku:string;warehouse_category:WarehouseCategory|"";description:string;quantity:string};
type Draft={location_id:string;entry_date:string;reason:string;notes:string;lines:DraftLine[]};
const blank=(date:string):Draft=>({location_id:"",entry_date:date,reason:"",notes:"",lines:[]});
const fromEntry=(e:Entry):Draft=>({location_id:String(e.location_id??e.location.id),entry_date:e.entry_date.slice(0,10),reason:e.reason??"",notes:e.notes??"",lines:(e.lines??[]).map(x=>({product_id:x.product_id,name:x.product_name,sku:x.product_sku,warehouse_category:readWarehouseCategory(x.warehouse_category),description:x.description??"",quantity:String(x.quantity)}))});
const identity=(e:Entry)=>e.source+":"+(e.source_id??e.id);
const routeFor=(r:Entry)=>r.source==="manual"?"/warehouse/entries?entry="+r.id:r.source==="supplier_ddt"?"/warehouse/deliveries?delivery="+(r.source_id??r.id):"/inventory/operations?section=orders&receiptOrder="+(r.source_id??r.id);
function Panel({title,children}:{title:string;children:ReactNode}){return <section className="se-panel"><h2 className="crm-home-band">{title}</h2>{children}</section>}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="se-field"><span>{label}</span>{children}</label>}
function Cmd({children,click,disabled,primary=false}:{children:ReactNode;click:()=>void;disabled?:boolean;primary?:boolean}){return <button type="button" className={"se-command"+(primary?" se-primary":"")} disabled={disabled} onClick={click}>{children}</button>}
function Summary({items}:{items:[string,ReactNode][]}){return <dl className="se-summary">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??"-"}</dd></div>)}</dl>}
function Table({headers,children,label}:{headers:string[];children:ReactNode;label:string}){return <div className="se-table" role="region" tabIndex={0} aria-label={label}><table><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}

export default function StockEntries(){
 const {user}=useSession(),{language,t,translateError,formatDate}=useTranslation();
 const today=()=>shopCalendarToday(user?.shop?.timezone);
 const l=(en:string,it:string)=>language==="it"?it:en;
 const has=(p:string)=>!!user?.permissions.includes(p);
 const read=has("stock.read"),catalog=has("products.read"),write=has("stock.write"),canCreate=read&&catalog&&write&&has("stock.create"),canEdit=read&&catalog&&write&&has("stock.edit"),canCorrect=read&&write&&has("stock.edit");
 const procure=read&&write&&has("procurement.read")&&has("procurement.write")&&(!user?.role?.startsWith("operator_")||has("procurement.receive"));
 const [params,setParams]=useSearchParams(),manualId=/^\d+$/.test(params.get("entry")??"")?Number(params.get("entry")):null;
 const [filters,setFilters]=useState({search:"",source:"",status:"",location_id:"",warehouse_category:"",date_from:"",date_to:""});
 const [page,setPage]=useState(1),[selectedKey,setSelectedKey]=useState<string|null>(manualId?"manual:"+manualId:null);
 const [sourceDialog,setSourceDialog]=useState(params.get("new")==="1"),[mode,setMode]=useState<"register"|"new"|"edit">("register");
 const [draft,setDraft]=useState<Draft>(()=>blank(today())),[editing,setEditing]=useState<Entry|null>(null);
 const [review,setReview]=useState<Entry|null>(null),[correction,setCorrection]=useState<Entry|null>(null),[addProduct,setAddProduct]=useState(false),[savingProduct,setSavingProduct]=useState(false);
 const [category,setCategory]=useState<WarehouseCategory|"">(""),[scan,setScan]=useState(""),[applied,setApplied]=useState(""),[product,setProduct]=useState<Product|null>(null);
 const [qty,setQty]=useState("1"),[description,setDescription]=useState(""),[replaceIndex,setReplaceIndex]=useState<number|null>(null);
 const [reason,setReason]=useState(""),[returns,setReturns]=useState<Record<number,string>>({});
 const [busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[error,setError]=useState(""),[lineError,setLineError]=useState("");
 const [matched,setMatched]=useState<Product[]>([]);
 const scanRef=useRef<HTMLInputElement>(null),lock=useRef(false),searchLock=useRef(false),createKey=useRef(""),operationKey=useRef("");
 const query=new URLSearchParams({page:String(page)});Object.entries(filters).forEach(([k,v])=>{if(v)query.set(k,v)});
 const list=useApiResource<Page<Entry>>(read?PATH+"?"+query:null),rows=list.error?[]:list.data?.data??[];
 const defaultRow=rows.find(row=>identity(row)===selectedKey)??(!selectedKey&&!manualId?rows[0]:undefined);
 const detailId=selectedKey?.startsWith("manual:")?Number(selectedKey.split(":")[1]):defaultRow?.source==="manual"?defaultRow.id:null;
 const detail=useApiResource<{data:Entry}>(read&&detailId?PATH+"/"+detailId:null),current=detailId?detail.data?.data:defaultRow;
 const options=useApiResource<{data:Options}>(read&&catalog?PATH+"/options":null);
 const stockFilters=useApiResource<{data:{locations:Named[]}}>(read&&!catalog?"/warehouse/stock-filters":null);
 const picks=useApiResource<{data:Options}>(mode!=="register"&&catalog&&draft.location_id?PATH+"/options?"+new URLSearchParams({location_id:draft.location_id,...(category?{warehouse_category:category}:{}),...(applied?{search:applied}:{})}):null);
 const locations=options.data?.data.locations??stockFilters.data?.data.locations??[],candidates=matched.length?matched:picks.data?.data.products??[];
 const fmt=(date?:string|null)=>date?formatDate(date):"-";
 const cat=(value?:string|null)=>{const key=readWarehouseCategory(value);return key?warehouseCategoryLabel(key,language):l("Unclassified","Non classificato")};
 const source=(v:Source)=>({manual:l("Manual / opening stock","Manuale / scorta iniziale"),supplier_ddt:l("Supplier DDT","DDT fornitore"),purchase_order:l("PO receipt","Ricezione ordine")}[v]??v);
 const status=(v:string)=>({draft:l("Draft","Bozza"),confirmed:l("Posted","Registrato"),corrected:l("Corrected","Rettificato"),reversed:l("Reversed","Stornato"),ordered:l("Ordered","Ordinato"),partially_received:l("Partially received","Parzialmente ricevuto"),received:l("Received","Ricevuto"),cancelled:l("Cancelled","Annullato")}[v]??v);
 const total=draft.lines.reduce((n,x)=>n+Number(x.quantity),0);
 const validDraft=!!(draft.location_id&&draft.entry_date&&draft.entry_date<=today()&&draft.reason.trim().length>=3&&draft.lines.length&&draft.lines.every(x=>validEntryQuantity(x.quantity))&&!product&&replaceIndex===null);
 const refresh=()=>{list.reload();detail.reload();options.reload();stockFilters.reload();picks.reload()};
 useEffect(()=>{if(params.get("new")==="1")setSourceDialog(true)},[params]);
 useEffect(()=>{if(manualId)setSelectedKey("manual:"+manualId)},[manualId]);
 function closeChooser(){setSourceDialog(false);if(params.has("new"))setParams(q=>{const n=new URLSearchParams(q);n.delete("new");return n},{replace:true})}
 function selectRow(row:Entry){setSelectedKey(identity(row));setParams(q=>{const n=new URLSearchParams(q);if(row.source==="manual")n.set("entry",String(row.id));else n.delete("entry");return n},{replace:true});setError("")}
 function filter(key:keyof typeof filters,value:string){setFilters(f=>({...f,[key]:value}));setPage(1);setSelectedKey(null);setParams(q=>{const n=new URLSearchParams(q);n.delete("entry");return n},{replace:true})}
 function clearLine(){setProduct(null);setDescription("");setQty("1");setScan("");setApplied("");setMatched([]);setReplaceIndex(null);setLineError("")}
 function begin(e?:Entry){if(e&&(!canEdit||e.status!=="draft")||!e&&!canCreate)return;closeChooser();setMode(e?"edit":"new");setEditing(e??null);setDraft(e?fromEntry(e):{...blank(today()),location_id:String(locations.find(x=>x.is_default)?.id??locations[0]?.id??"")});setError("");clearLine();setCategory("");createKey.current=crypto.randomUUID();operationKey.current=crypto.randomUUID()}
 function pick(p:Product){setProduct(p);setScan(p.sku||p.barcode||p.internal_code||p.name);setDescription(p.description??[p.brand,p.model,p.color].filter(Boolean).join(" / "));setCategory(readWarehouseCategory(p.warehouse_category));setLineError("");setMatched([])}
 async function find(exactOnly:boolean){const code=scan.trim();if(!code||searchLock.current||!draft.location_id)return;searchLock.current=true;setSearching(true);setLineError("");setProduct(null);setApplied(code);try{
  const response=await api.request<{data:Options}>(PATH+"/options?"+new URLSearchParams({location_id:draft.location_id,...(category?{warehouse_category:category}:{}),search:code}));
  const products=response.data.products;setMatched(products);const matches=products.filter(p=>exactStockEntryMatch(p,code));
  if(matches.length===1&&response.data.exact_match_count===1)pick(matches[0]);
  else if(exactOnly)setLineError(matches.length||response.data.exact_match_count>1?l("Ambiguous code. Select the correct product.","Codice ambiguo. Seleziona il prodotto corretto."):l("No exact match. Select a product from search results.","Nessuna corrispondenza esatta. Seleziona un prodotto dai risultati."));
  else if(!products.length)setLineError(l("No products found.","Nessun prodotto trovato."));
 }catch(e){setLineError(e instanceof Error?translateError(e.message):l("Search failed","Ricerca fallita"))}finally{searchLock.current=false;setSearching(false)}}
 function addLine(){if(!product||!validEntryQuantity(qty))return;const duplicate=draft.lines.findIndex((x,i)=>x.product_id===product.id&&i!==replaceIndex);
  if(duplicate!==-1){setLineError(l("Product already staged. Edit its existing quantity.","Il prodotto è già presente. Modifica la quantità della riga esistente."));return}
  if(draft.lines.length>=100&&replaceIndex===null){setLineError(l("Maximum 100 products per entry.","Massimo 100 prodotti per carico."));return}
  const line:DraftLine={product_id:product.id,name:product.name,sku:product.sku,warehouse_category:readWarehouseCategory(product.warehouse_category),description:description.trim(),quantity:qty};
  setDraft(d=>({...d,lines:replaceIndex===null?[...d.lines,line]:d.lines.map((x,i)=>i===replaceIndex?line:x)}));clearLine();scanRef.current?.focus()
 }
 async function run(f:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await f()}catch(e){setError(e instanceof Error?translateError(e.message):l("Request failed","Operazione non riuscita"))}finally{lock.current=false;setBusy(false)}}
 async function save(thenReview:boolean){if(!validDraft||(editing?!canEdit:!canCreate)||thenReview&&!canCreate)return;await run(async()=>{
  const body={entry_date:draft.entry_date,location_id:Number(draft.location_id),reason:draft.reason.trim(),notes:draft.notes.trim()||null,lines:draft.lines.map(x=>({product_id:x.product_id,quantity:Number(x.quantity),description:x.description||null}))};
  const r=editing?await api.request<{data:Entry}>(PATH+"/"+editing.id,{method:"PUT",body:JSON.stringify({...body,version:editing.version})}):await api.post<{data:Entry}>(PATH,{...body,creation_key:createKey.current});
  setEditing(r.data);setDraft(fromEntry(r.data));selectRow(r.data);refresh();
  if(thenReview){operationKey.current=crypto.randomUUID();setReview(r.data)}else{setMode("register");toast.success(l("Stock entry draft saved","Bozza del carico salvata"))}
 })}
 async function confirm(){if(!review||!canCreate)return;await run(async()=>{const r=await api.post<{data:Entry}>(PATH+"/"+review.id+"/confirm",{version:review.version,creation_key:operationKey.current});setReview(null);setEditing(null);selectRow(r.data);setMode("register");refresh();toast.success(l("Stock entry confirmed","Carico confermato"))})}
 function startCorrection(e:Entry){setCorrection(e);setReturns({});setReason("");setError("");operationKey.current=crypto.randomUUID()}
 async function correct(){if(!correction||!canCorrect||!reason.trim())return;const items=(correction.lines??[]).flatMap(x=>{const v=returns[x.id];return v&&validEntryQuantity(v)&&Number(v)<=Number(x.correctable_quantity??0)?[{id:x.id,quantity:Number(v)}]:[]});if(!items.length)return;await run(async()=>{const r=await api.post<{data:Entry}>(PATH+"/"+correction.id+"/correct",{version:correction.version,creation_key:operationKey.current,reason:reason.trim(),items});setCorrection(null);selectRow(r.data);refresh();toast.success(l("Correction recorded","Rettifica registrata"))})}
 function editLine(x:DraftLine,i:number){setProduct({id:x.product_id,name:x.name,sku:x.sku,warehouse_category:x.warehouse_category||null,status:"active"} as Product);setCategory(x.warehouse_category);setScan(x.sku);setDescription(x.description);setQty(x.quantity);setReplaceIndex(i);setLineError("")}
 if(!read)return <p role="alert">{t("inventoryOps.noAccess")}</p>;
 const showNew=canCreate||procure,manual=current?.source==="manual";
 const canAmend=!!(manual&&current?.status==="draft"&&canEdit);
 const canReturn=!!(manual&&current?.status!=="draft"&&canCorrect&&current?.lines?.some(x=>(x.correctable_quantity??0)>0));
 const reviewRows=review?.lines??[],correctionRows=correction?.lines??[];
 const correctionValid=correctionRows.some(x=>validEntryQuantity(returns[x.id]??"")&&Number(returns[x.id])<=Number(x.correctable_quantity??0))&&correctionRows.every(x=>!returns[x.id]||returns[x.id]==="0"||(validEntryQuantity(returns[x.id])&&Number(returns[x.id])<=Number(x.correctable_quantity??0)))&&reason.trim().length>=3;
 return <InventoryOperationsFrame current="balances" title={l("Stock entries","Carichi di magazzino")}
  subtitle={l("Receive products manually or through existing supplier DDT and purchase orders. Drafts do not update stock.","Carichi manuali o da DDT fornitore e ordini esistenti. Le bozze non aggiornano le scorte.")}
  actions={<>{showNew&&<button type="button" className="warehouse-entry-primary" disabled={busy||mode!=="register"} onClick={()=>setSourceDialog(true)}>{l("New Stock Entry","Nuovo carico di magazzino")}</button>}
   {canAmend&&mode==="register"&&<button type="button" onClick={()=>begin(current)}>{l("Edit Stock Entry","Modifica carico di magazzino")}</button>}
   {mode!=="register"&&<><button type="button" disabled={!validDraft||busy||!!editing&&!canEdit} onClick={()=>void save(false)}>{l("Save draft","Salva bozza")}</button>{canCreate&&<button type="button" className="warehouse-entry-primary" disabled={!validDraft||busy||!!editing&&!canEdit} onClick={()=>void save(true)}>{l("Save Stock Entry","Salva carico di magazzino")}</button>}</>}
   {canReturn&&mode==="register"&&<button type="button" onClick={()=>startCorrection(current!)}>{l("Correct posted entry","Rettifica carico registrato")}</button>}
   <Link to="/inventory">{l("Stock balances","Giacenze")}</Link>{has("procurement.read")&&<Link to="/warehouse/deliveries">{l("Incoming supplier DDT","DDT fornitore in entrata")}</Link>}<Link to="/warehouse/movements">{l("Stock movement history","Storico movimenti")}</Link>
   <button type="button" disabled={busy} onClick={refresh}>{t("common.refresh")}</button></>}>
  <div className="stock-entry" aria-label={l("Stock entry workbench","Area carichi magazzino")}>
   {error&&<p role="alert" className="se-error">{error}</p>}
   {mode==="register"?<>
    <div className="se-tabs"><Cmd primary click={()=>{setFilters({search:"",source:"",status:"",location_id:"",warehouse_category:"",date_from:"",date_to:""});setPage(1);setSelectedKey(null);setParams({},{replace:true})}}>{l("Register","Registro")}</Cmd>
      {showNew&&<Cmd click={()=>setSourceDialog(true)}>{l("New Stock Entry","Nuovo carico di magazzino")}</Cmd>}{canAmend&&<Cmd click={()=>begin(current)}>{l("Edit Stock Entry","Modifica carico di magazzino")}</Cmd>}</div>
    <Panel title={l("Stock entry register","Registro carichi")}>
     <div className="se-fields se-filters">
      <Field label={l("Entry number / barcode","Numero carico / barcode")}><input value={filters.search} maxLength={150} onChange={e=>filter("search",e.target.value)}/></Field>
      <Field label={l("Source","Origine")}><select value={filters.source} onChange={e=>filter("source",e.target.value)}><option value="">{l("All sources","Tutte")}</option><option value="manual">{source("manual")}</option>{has("procurement.read")&&<><option value="supplier_ddt">{source("supplier_ddt")}</option><option value="purchase_order">{source("purchase_order")}</option></>}</select></Field>
      <Field label={l("Status","Stato")}><select value={filters.status} onChange={e=>filter("status",e.target.value)}><option value="">{l("All statuses","Tutti")}</option>{["draft","confirmed","corrected","reversed","ordered","partially_received","received","cancelled"].map(v=><option value={v} key={v}>{status(v)}</option>)}</select></Field>
      <Field label={l("Location","Sede")}><select value={filters.location_id} onChange={e=>filter("location_id",e.target.value)}><option value="">{l("All locations","Tutte")}</option>{locations.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></Field>
      <Field label={l("Category","Categoria")}><select value={filters.warehouse_category} onChange={e=>filter("warehouse_category",e.target.value)}><option value="">{l("All categories","Tutte")}</option>{warehouseCategories.map(x=><option value={x} key={x}>{warehouseCategoryLabel(x,language)}</option>)}</select></Field>
      <Field label={l("From","Da")}><input type="date" value={filters.date_from} onChange={e=>filter("date_from",e.target.value)}/></Field>
      <Field label={l("Through","A")}><input type="date" value={filters.date_to} min={filters.date_from||undefined} onChange={e=>filter("date_to",e.target.value)}/></Field>
     </div>
     {list.loading&&<CrmLoading label={l("Loading stock entries","Caricamento carichi")}/>}
     {list.error&&<p role="alert" className="se-error">{translateError(list.error)} <Cmd click={list.reload}>{t("common.retry")}</Cmd></p>}
     <Table label={l("Stock entry register table","Tabella registro carichi")} headers={[l("Entry","Carico"),l("Date","Data"),l("Source","Origine"),l("Location","Sede"),l("Qty","Qtà"),l("Operator","Operatore"),l("Status","Stato"),l("Action","Azione")]}>
      {rows.map(row=><tr key={identity(row)} className={identity(row)===(selectedKey??(defaultRow?identity(defaultRow):""))?"is-selected":undefined}><td><button type="button" onClick={()=>selectRow(row)}>{row.number}</button></td><td>{fmt(row.entry_date)}</td><td>{source(row.source)}</td><td>{row.location?.name??"-"}</td><td>{row.quantity_total}</td><td>{row.operator_name??"-"}</td><td>{status(row.status)}</td><td>{row.source==="manual"?<Cmd click={()=>selectRow(row)}>{l("Details","Dettagli")}</Cmd>:<Link to={routeFor(row)}>{l("Open source","Apri origine")}</Link>}</td></tr>)}
     </Table>
     {!list.loading&&!list.error&&!rows.length&&<p role="status" className="se-note">{l("No stock entries match your filters.","Nessun carico corrisponde ai filtri.")}</p>}
     <div className="se-pager"><Paging data={list.data} page={page} loading={list.loading} onChange={setPage}/></div>
    </Panel>
    {detailId&&detail.loading&&<CrmLoading label={l("Loading details","Caricamento dettagli")}/>}
    {detailId&&detail.error&&<p role="alert" className="se-error">{translateError(detail.error)}</p>}
    {current&&<Panel title={l("Selected entry","Carico selezionato")+" • "+current.number}>
      <Summary items={[[l("Source","Origine"),source(current.source)],[l("Status","Stato"),status(current.status)],[l("Location","Sede"),current.location?.name],[l("Received quantity","Quantità ricevuta"),current.quantity_total],[l("Corrected quantity","Quantità rettificata"),current.returned_quantity_total??0],[l("Date","Data"),fmt(current.entry_date)],[l("Created by","Creato da"),current.created_operator_name??"-"],[l("Posted by","Registrato da"),current.confirmed_operator_name??"-"]]}/>
      {current.reason&&<p className="se-note">{l("Reason","Motivo")}: {current.reason}</p>}{current.notes&&<p className="se-note">{l("Notes","Note")}: {current.notes}</p>}{current.confirmed_at&&<p className="se-note">{l("Posted on","Registrato il")}: {fmt(current.confirmed_at)}</p>}
      {current.source!=="manual"?<Link className="se-command" to={routeFor(current)}>{l("Open source record","Apri documento origine")}</Link>:<>
       <Table label={l("Entry lines","Righe carico")} headers={[l("Product / SKU","Prodotto / SKU"),l("Category","Categoria"),l("Description","Descrizione"),l("Received","Ricevuto"),l("Corrected","Rettificato"),l("Movement","Movimento")]}>{(current.lines??[]).map(x=><tr key={x.id}><td>{catalog?<Link to={"/products/"+x.product_id}>{x.product_name} / {x.product_sku}</Link>:x.product_name+" / "+x.product_sku}</td><td>{cat(x.warehouse_category)}</td><td>{x.description??"-"}</td><td>{x.quantity}</td><td>{x.returned_quantity??0}</td><td>{x.stock_movement_id??"-"}</td></tr>)}</Table>
       <div className="se-actions">{canAmend&&<Cmd click={()=>begin(current)}>{l("Edit Stock Entry","Modifica carico di magazzino")}</Cmd>}{current.status==="draft"&&canCreate&&<Cmd primary click={()=>{setReview(current);operationKey.current=crypto.randomUUID();setError("")}}>{l("Save Stock Entry","Salva carico di magazzino")}</Cmd>}{canReturn&&<Cmd click={()=>startCorrection(current)}>{l("Correct posted entry","Rettifica carico registrato")}</Cmd>}</div>
       {!!current.stock_movements?.length&&<Table label={l("Stock movements","Movimenti magazzino")} headers={[l("Movement","Movimento"),l("Quantity","Quantità"),l("Reason","Motivo"),l("Date","Data"),l("Operator","Operatore")]}>{current.stock_movements.map(x=><tr key={x.id}><td>#{x.id}</td><td>{x.quantity_delta}</td><td>{x.reason}</td><td>{fmt(x.created_at)}</td><td>{x.actor_name??"-"}</td></tr>)}</Table>}
       {!!current.corrections?.length&&<Table label={l("Corrections","Rettifiche")} headers={[l("Correction","Rettifica"),l("Reason","Motivo"),l("Operator","Operatore"),l("Date","Data")]}>{current.corrections.map(x=><tr key={x.id}><td>#{x.id}</td><td>{x.reason}</td><td>{x.actor_name??"-"}</td><td>{fmt(x.created_at)}</td></tr>)}</Table>}
       {current.status!=="draft"&&<p className="se-note">{l("Posted quantities cannot be overwritten. Use an audited correction to reduce available unbatched quantity.","Le quantità registrate non si sovrascrivono. Usa una rettifica tracciata per ridurre la disponibilità senza lotto.")}</p>}
      </>}
    </Panel>}
   </>:<>
    <div className="se-tabs"><Cmd disabled={busy} click={()=>setMode("register")}>{l("Register","Registro")}</Cmd><span className="se-command se-primary">{mode==="new"?l("New Stock Entry","Nuovo carico di magazzino"):l("Edit Stock Entry","Modifica carico di magazzino")}</span></div>
    <Panel title={l("Entry information","Dati carico")}>
      <div className="se-fields">
        <Field label={l("Entry number","Numero carico")}><output>{editing?.number??l("Generated automatically","Generato automaticamente")}</output></Field>
        <Field label={l("Entry date","Data carico")}><input type="date" max={today()} value={draft.entry_date} disabled={busy} onChange={e=>setDraft(d=>({...d,entry_date:e.target.value}))}/></Field>
        <Field label={l("Receipt source","Origine carico")}><output>{source("manual")}</output></Field>
        <Field label={l("Location","Sede")}><select value={draft.location_id} disabled={busy||searching} onChange={e=>{setDraft(d=>({...d,location_id:e.target.value}));clearLine()}}><option value="">{l("Select location","Seleziona sede")}</option>{locations.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></Field>
        <Field label={l("Reason","Motivo")}><input value={draft.reason} maxLength={2000} disabled={busy} onChange={e=>setDraft(d=>({...d,reason:e.target.value}))}/></Field>
      </div>
      <p className="se-note">{l("Manual entry is for ordinary unbatched stock. For supplier goods, costs, lots or expiry dates, use the supplier DDT or purchase-order receipt.","Il carico manuale è per merce senza lotto. Per merce fornitore, costi, lotti o scadenze usa DDT o ricezione ordine.")}</p>
    </Panel>
    <Panel title={l("Select category and scan or choose product","Seleziona categoria e scansiona o scegli prodotto")}>
      <div className="se-fields se-picker">
        <Field label={l("Product category","Categoria prodotto")}><select value={category} disabled={busy||searching} onChange={e=>{setCategory(readWarehouseCategory(e.target.value));clearLine()}}><option value="">{l("All categories","Tutte")}</option>{warehouseCategories.map(x=><option value={x} key={x}>{warehouseCategoryLabel(x,language)}</option>)}</select></Field>
        <Field label={l("Barcode / SKU","Barcode / SKU")}><input ref={scanRef} value={scan} disabled={busy||searching} maxLength={150} onChange={e=>{setScan(e.target.value);setProduct(null);setLineError("")}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void find(true)}}}/></Field>
        <Field label={l("Matched product","Prodotto trovato")}><select value={product?.id??""} disabled={busy||searching} onChange={e=>{const p=candidates.find(p=>p.id===Number(e.target.value));if(p)pick(p);else setProduct(null)}}><option value="">{l("Choose product","Scegli prodotto")}</option>{product&&!candidates.some(x=>x.id===product.id)&&<option value={product.id}>{product.sku} • {product.name}</option>}{candidates.map(p=><option key={p.id} value={p.id}>{p.sku} • {p.name}</option>)}</select></Field>
        <Field label={l("Description","Descrizione")}><input value={description} disabled={busy} maxLength={500} onChange={e=>setDescription(e.target.value)}/></Field>
        <Field label={l("Quantity","Quantità")}><input type="number" min={1} max={1000000} step={1} value={qty} disabled={busy} onChange={e=>setQty(e.target.value)}/></Field>
      </div>
      {picks.loading&&<CrmLoading label={l("Loading products","Caricamento prodotti")}/>}
      {picks.error&&<p role="alert" className="se-error">{translateError(picks.error)}</p>}{lineError&&<p role="alert" className="se-error">{lineError}</p>}
      {product&&<Summary items={[[l("Brand","Marca"),product.brand||"-"],[l("Model","Modello"),product.model||"-"],[l("Colour","Colore"),product.color||"-"],[l("Material","Materiale"),product.material||"-"],...warehouseFields(readWarehouseCategory(product.warehouse_category)).flatMap(key=>product.warehouse_attributes?.[key]?[[warehouseFieldLabel(key,language),product.warehouse_attributes[key]] as [string,ReactNode]]:[])]}/>}
      <div className="se-actions"><Cmd click={()=>void find(false)} disabled={!scan.trim()||!draft.location_id||busy||searching}>{l("Find product","Cerca prodotto")}</Cmd><Cmd primary click={addLine} disabled={busy||searching||!product||!validEntryQuantity(qty)}>{replaceIndex===null?l("Add line","Aggiungi riga"):l("Update line","Aggiorna riga")}</Cmd><Cmd click={clearLine} disabled={busy||searching}>{l("Clear","Pulisci")}</Cmd>
       {has("products.write")&&has("products.create")&&<Cmd click={()=>setAddProduct(true)} disabled={busy||searching}>{l("Create product in catalog","Crea prodotto nel catalogo")}</Cmd>}</div>
    </Panel>
    <Panel title={l("Staged product lines","Righe prodotto in bozza")}>
      <Table label={l("Staged lines","Righe in bozza")} headers={[l("Category","Categoria"),"SKU",l("Description / variant","Descrizione / variante"),l("Location","Sede"),l("Qty","Qtà"),l("Actions","Azioni")]}>{draft.lines.map((x,i)=><tr key={x.product_id}><td>{cat(x.warehouse_category)}</td><td>{x.sku}</td><td>{x.name} {x.description&&" / "+x.description}</td><td>{locations.find(a=>String(a.id)===draft.location_id)?.name??"-"}</td><td>{x.quantity}</td><td><Cmd disabled={busy} click={()=>editLine(x,i)}>{l("Edit","Modifica")}</Cmd> <Cmd disabled={busy} click={()=>{setDraft(d=>({...d,lines:d.lines.filter((_,j)=>j!==i)}));clearLine()}}>{l("Remove","Rimuovi")}</Cmd></td></tr>)}</Table>
      <Summary items={[[l("Distinct products","Prodotti distinti"),draft.lines.length],[l("Total units","Totale unità"),total],[l("Status","Stato"),l("Draft","Bozza")],[l("Stock impact","Effetto giacenza"),l("Not posted","Non registrato")]]}/>
      <div className="se-fields"><Field label={l("Notes","Note")}><textarea maxLength={4000} value={draft.notes} disabled={busy} onChange={e=>setDraft(d=>({...d,notes:e.target.value}))}/></Field></div>
      <div className="se-actions"><Cmd disabled={busy} click={()=>setMode("register")}>{t("common.cancel")}</Cmd><Cmd disabled={!validDraft||busy||!!editing&&!canEdit} click={()=>void save(false)}>{l("Save draft","Salva bozza")}</Cmd>{canCreate&&<Cmd primary disabled={!validDraft||busy||!!editing&&!canEdit} click={()=>void save(true)}>{l("Save Stock Entry","Salva carico di magazzino")}</Cmd>}</div>
    </Panel>
   </>}
   {sourceDialog&&showNew&&<Dialog open onOpenChange={open=>{if(!open)closeChooser()}}><DialogContent className="stock-entry-dialog"><DialogHeader><DialogTitle>{l("New Stock Entry — select source","Nuovo carico — seleziona origine")}</DialogTitle><DialogDescription>{l("Choose how the stock enters the store.","Scegli come entra la merce in negozio.")}</DialogDescription></DialogHeader><DialogBody>
    {canCreate&&<div className="se-source"><div><strong>{source("manual")}</strong><p>{l("Ordinary unbatched stock, without a supplier document.","Merce senza lotto e senza documento fornitore.")}</p></div><Cmd primary click={()=>begin()}>{l("Continue","Continua")}</Cmd></div>}
    {procure&&<><div className="se-source"><div><strong>{l("Incoming supplier DDT","DDT fornitore in entrata")}</strong><p>{l("Real supplier, DDT number, optional purchase order.","Fornitore, numero DDT e ordine facoltativo.")}</p></div><Link className="se-command" to="/warehouse/deliveries?new=1">{l("Open DDT","Apri DDT")}</Link></div><div className="se-source"><div><strong>{l("Receive purchase order","Ricevi ordine di acquisto")}</strong><p>{l("Choose an existing ordered or partially received purchase order.","Scegli un ordine esistente ordinato o parzialmente ricevuto.")}</p></div><Link className="se-command" to="/inventory/operations?section=orders&warehouseReceive=1">{l("Open PO","Apri ordine")}</Link></div></>}
   </DialogBody><DialogFooter><Cmd click={closeChooser}>{t("common.cancel")}</Cmd></DialogFooter></DialogContent></Dialog>}
   {review&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setReview(null)}}><DialogContent className="stock-entry-dialog"><DialogHeader><DialogTitle>{l("Review and confirm Stock Entry","Verifica e conferma carico")}</DialogTitle><DialogDescription>{review.number} • {review.location?.name}</DialogDescription></DialogHeader><DialogBody>
    <p className="se-note">{l("The following quantities will be posted once. No invoice, payment or additional product is created. Current balances are a preview and may change before confirmation.","Le seguenti quantità saranno registrate una sola volta. Nessuna fattura, pagamento o nuovo prodotto verrà creato. Le giacenze mostrate sono una stima.")}</p>
    <Table label={l("Review quantities","Verifica quantità")} headers={[l("Product","Prodotto"),l("Before","Prima"),l("Received","Ricevuto"),l("After","Dopo")]}>{reviewRows.map(x=><tr key={x.id}><td>{x.product_name}</td><td>{x.on_hand??"-"}</td><td>{x.quantity}</td><td>{x.on_hand==null?"-":x.on_hand+x.quantity}</td></tr>)}</Table>
    {error&&<p role="alert" className="se-error">{error}</p>}
   </DialogBody><DialogFooter><Cmd disabled={busy} click={()=>setReview(null)}>{l("Return to editing","Torna alla modifica")}</Cmd><Cmd primary disabled={busy} click={()=>void confirm()}>{l("Confirm Save Stock Entry","Conferma salvataggio carico")}</Cmd></DialogFooter></DialogContent></Dialog>}
   {correction&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setCorrection(null)}}><DialogContent className="stock-entry-dialog"><DialogHeader><DialogTitle>{l("Correct stock entry","Rettifica carico")}</DialogTitle><DialogDescription>{correction.number}</DialogDescription></DialogHeader><DialogBody><p className="se-note">{l("Post an audited compensating reduction, limited to unbatched available stock. Original receipts remain in history.","Registra una riduzione compensativa tracciata, limitata alla disponibilità senza lotto. Il carico originale resta nello storico.")}</p>
    <div className="se-fields">{correctionRows.map(x=><Field key={x.id} label={x.product_name+" • "+l("Maximum","Massimo")+": "+(x.correctable_quantity??0)}><input type="number" step={1} min={0} max={x.correctable_quantity??0} disabled={busy||!(x.correctable_quantity??0)} value={returns[x.id]??""} onChange={e=>setReturns(r=>({...r,[x.id]:e.target.value}))}/></Field>)}<Field label={l("Correction reason","Motivo rettifica")}><textarea maxLength={2000} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></Field></div>{error&&<p role="alert" className="se-error">{error}</p>}
   </DialogBody><DialogFooter><Cmd disabled={busy} click={()=>setCorrection(null)}>{t("common.cancel")}</Cmd><Cmd primary disabled={busy||!correctionValid} click={()=>void correct()}>{l("Confirm correction","Conferma rettifica")}</Cmd></DialogFooter></DialogContent></Dialog>}
   {addProduct&&<Dialog open onOpenChange={open=>{if(!open&&!savingProduct)setAddProduct(false)}}><DialogContent className="stock-entry-catalog-dialog" onEscapeKeyDown={e=>{if(savingProduct)e.preventDefault()}} onInteractOutside={e=>{if(savingProduct)e.preventDefault()}}><DialogHeader><DialogTitle>{l("Create product in catalog","Crea prodotto nel catalogo")}</DialogTitle><DialogDescription>{l("The product is created with zero opening quantity. Add it to this receipt after saving.","Il prodotto viene creato con quantità iniziale zero. Aggiungilo al carico dopo il salvataggio.")}</DialogDescription></DialogHeader><DialogBody><ProductEditor stockEntry={{category,onSavingChange:setSavingProduct,onCancel:()=>{if(!savingProduct)setAddProduct(false)},onCreated:p=>{pick(p);setAddProduct(false);picks.reload()}}}/></DialogBody></DialogContent></Dialog>}
  </div>
 </InventoryOperationsFrame>
}
