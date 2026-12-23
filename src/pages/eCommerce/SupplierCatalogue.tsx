import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileArchive, FileCheck2, ListChecks, PackageCheck } from "lucide-react";
import { SupplierCatalogueRecord } from "./SupplierCatalogueRecord";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CrmLoading } from "@/components/ui/crm-loading";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import type { Page } from "../../../../contracts/customers";
import type { ApiEnvelope } from "../../../../contracts/session";
import { InventoryActions } from "./InventoryOperationsFrame";
import { money, type Supplier } from "./procurement-workbench-shared";
import { warehouseCategoryLabel, readWarehouseCategory } from "./warehouse-product";
import { CatalogueField, SupplierCatalogueProfile } from "./SupplierCatalogueProfile";
import { catalogueAccess, cataloguePath, catalogueReceiptUrl, supplierCatalogueUrl, positiveId, canCommitCatalogue, catalogueIssuesCsv, reportedCatalogueIssues, recordGroups, uniqueCatalogueBarcode, type RecordGroup, type CatalogueItem, type CatalogueImport } from "./supplier-catalogue";
import "./supplier-catalogue.css";

type Browse = Page<CatalogueItem> & {summary:{total:number;linked:number;catalogue_only:number;groups:Record<string,number>}};
type DialogState = {type:"import"; initial?:CatalogueImport} | {type:"profile"; observed?:{groups:Record<string,number>;brands?:Record<string,number>}} | null;

function useCatText(){const {t}=useTranslation();return (key:string)=>t("catalogue."+key);}
function Panel({title,children}:{title:string;children:ReactNode}) {
  return <section className="crm-catalogue-pane"><h2 className="crm-catalogue-band">{title}</h2><div className="crm-catalogue-body">{children}</div></section>;
}
function Metric({label,value,detail}:{label:string;value:number|string;detail?:string}){return <div className="crm-catalogue-card"><strong>{label}</strong><b>{value}</b>{detail&&<small>{detail}</small>}</div>;}
function Pager({page,last,busy,onChange}:{page:number;last:number;busy?:boolean;onChange:(page:number)=>void}){const {t}=useTranslation();return <div className="crm-catalogue-commands"><Button size="sm" variant="outline" disabled={busy||page<2} onClick={()=>onChange(page-1)}>{t("common.previous")}</Button><span aria-live="polite">{page} / {Math.max(last,1)}</span><Button size="sm" variant="outline" disabled={busy||page>=last} onClick={()=>onChange(page+1)}>{t("common.next")}</Button></div>;}
function exportIssues(batch:CatalogueImport, zeroPriceMessage:string) {
  const url = URL.createObjectURL(new Blob([catalogueIssuesCsv(reportedCatalogueIssues(batch,zeroPriceMessage))],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="supplier-catalogue-issues-"+batch.id+".csv";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function mappedAmount(item:CatalogueItem,field:"cost_minor"|"retail_price_minor",language:string) {
  const value=item[field];
  if(value==null||!item.currency||item.price_decimals==null)return "—";
  try{return money(value,item.price_decimals,language,item.currency);}catch{return String(value);}
}

export default function SupplierCatalogue({history=false}:{history?:boolean}) {
  const { user }=useSession(), {t,translateError}=useTranslation(),l=useCatText();
  const access=catalogueAccess(user?.permissions,user?.role);
  const [params,setParams]=useSearchParams();
  const supplier=positiveId(params.get("supplier"));
  const [supplierSearch,setSupplierSearch]=useState(""),[supplierPage,setSupplierPage]=useState(1);
  const [supplierNames,setSupplierNames]=useState<Record<number,Supplier>>({});
  const [startImport,setStartImport]=useState(false);
  const supplierList=useApiResource<Page<Supplier>>(access.read?"/suppliers?"+new URLSearchParams({search:supplierSearch,kind:"supplier",active:"1",page:String(supplierPage),per_page:"100"}):null);
  useEffect(()=>{if(supplierList.data){setSupplierNames(old=>({...old,...Object.fromEntries(supplierList.data!.data.map(s=>[s.id,s]))}));}},[supplierList.data]);
  const selectedSupplier=supplier?supplierNames[supplier]:undefined;
  function changeSupplier(value:string){setParams(old=>{const next=new URLSearchParams(old);const id=positiveId(value);if(id)next.set("supplier",String(id));else next.delete("supplier");return next;});}
  if(!access.read||history&&!access.history)return <p role="alert">{l("noAccess")}</p>;
  return <div className="crm-catalogue">
    <Panel title={history?l("history"):l("title")}>
      <p>{history?l("historySubtitle"):l("subtitle")}</p>
      <div className="crm-catalogue-filters">
        <CatalogueField label={l("supplierSearch")}><Input value={supplierSearch} maxLength={100} onChange={e=>{setSupplierSearch(e.target.value);setSupplierPage(1);}}/></CatalogueField>
        <CatalogueField label={l("supplier")}><select aria-label={l("selectSupplier")} value={supplier??""} onChange={e=>changeSupplier(e.target.value)}><option value="">{l("selectSupplier")}</option>
          {supplier&&!selectedSupplier&&<option value={supplier}>#{supplier}</option>}
          {selectedSupplier&&!supplierList.data?.data.some(s=>s.id===selectedSupplier.id)&&<option value={selectedSupplier.id}>{selectedSupplier.name}</option>}
          {supplierList.data?.data.map(s=><option key={s.id} value={s.id}>{s.name} / {s.code}</option>)}</select></CatalogueField>
        <div><span>{l("supplierPage")}</span><Pager page={supplierPage} last={supplierList.data?.last_page??1} busy={supplierList.loading} onChange={setSupplierPage}/></div>
      </div>
      {supplierList.loading&&<CrmLoading label={t("common.loading")}/>}
      {supplierList.error&&<p role="alert">{translateError(supplierList.error)}</p>}
    </Panel>
    {supplier ? <SupplierWorkspace key={supplier+":"+history} supplier={supplier} name={selectedSupplier?.name??"#"+supplier} history={history} access={access} onChangeSupplier={id=>changeSupplier(String(id))}/> :
      <><p className="crm-catalogue-note">{l("supplierPrompt")}</p><InventoryActions><div className="crm-catalogue-rail">{access.import&&<button data-primary="true" onClick={()=>setStartImport(true)}>{l("importZip")}</button>}<Link to="/inventory/operations?section=suppliers">{t("inventoryOps.suppliers")}</Link></div></InventoryActions></>}
    {startImport&&access.import&&<SupplierImportDialog canCost={access.cost} canEditProfile={access.editProfile} onClose={id=>{setStartImport(false);if(id)changeSupplier(String(id));}} onComplete={()=>{}}/>}
  </div>;
}

function SupplierWorkspace({supplier,name,history,access,onChangeSupplier}:{supplier:number;name:string;history:boolean;access:ReturnType<typeof catalogueAccess>;onChangeSupplier:(id:number)=>void}) {
  const {user}=useSession(),{t,language,translateError}=useTranslation(),l=useCatText();
  const [search,setSearch]=useState(""),[group,setGroup]=useState(""),[linkStatus,setLinkStatus]=useState(""),[page,setPage]=useState(1);
  const [revisionId,setRevisionId]=useState<number|null>(null),[itemId,setItemId]=useState<number|null>(null);
  const [historyFilter,setHistoryFilter]=useState("");
  const [dialog,setDialog]=useState<DialogState>(null);
  const [profileHint,setProfileHint]=useState("");
  const [recordOpen,setRecordOpen]=useState(false),[recordTab,setRecordTab]=useState<RecordGroup|"">("");
  const [pendingPick,setPendingPick]=useState<"first"|"last"|{barcode:string}|null>(null),[recordError,setRecordError]=useState("");
  const base=cataloguePath(supplier);
  const browseParams=new URLSearchParams({page:String(page),search,group,link_status:linkStatus});
  if(recordTab)for(const category of recordGroups[recordTab])browseParams.append("warehouse_categories[]",category);
  const browsed=useApiResource<Browse>(!history?base+"?"+browseParams:null);
  const revisions=useApiResource<Page<CatalogueImport>>(history?base+"/imports?"+new URLSearchParams({page:String(page),...(historyFilter?{status:historyFilter}:{})}):null);
  const revision=useApiResource<ApiEnvelope<CatalogueImport>>(history&&revisionId?base+"/imports/"+revisionId:null);
  const selected=browsed.data?.data.find(item=>item.id===itemId);
  const historyBatch=revision.data?.data;
  const visibleRevisions=revisions.data?.data??[];
  const records=browsed.data?.data??[];
  const recordIndex=records.findIndex(item=>item.id===itemId);
  useEffect(()=>{
    if(!pendingPick||browsed.loading||!browsed.data||browsed.error)return;
    const rows=browsed.data.data;
    if(typeof pendingPick==="object"){
      const term=pendingPick.barcode;
      const match=uniqueCatalogueBarcode(rows,term);
      setItemId(match?.id??null);
      if(!match)setRecordError(language==="it"?"Nessun codice a barre univoco corrispondente.":"No unique exact barcode match.");
    }else setItemId((pendingPick==="first"?rows[0]:rows[rows.length-1])?.id??null);
    setPendingPick(null);
  },[pendingPick,browsed.loading,browsed.data,browsed.error,language]);
  function resetPage(){setPage(1);setItemId(null);setRevisionId(null);setRecordTab("");setPendingPick(null);setRecordError("");}
  function openRecord(id:number){setItemId(id);setRecordOpen(true);setRecordError("");}
  function openImport(){if(!history){setRecordOpen(true);if(!selected)setPendingPick("first");}setDialog({type:"import"});}
  function moveRecord(delta:-1|1){
    setRecordError("");const next=records[recordIndex+delta];
    if(next){setItemId(next.id);return;}
    if(delta===-1&&page>1||delta===1&&page<(browsed.data?.last_page??1)){setItemId(null);setPendingPick(delta===1?"first":"last");setPage(v=>v+delta);}
  }
  function chooseRecordGroup(next:RecordGroup){setRecordTab(next);setGroup("");setSearch("");setPage(1);setItemId(null);setPendingPick("first");setRecordError("");}
  function searchRecord(term:string,exact:boolean){setSearch(term);setPage(1);setItemId(null);setPendingPick(exact?{barcode:term}:"first");setRecordError("");}

  function refresh(){browsed.reload();revisions.reload();if(revisionId)revision.reload();}
  function close(){setDialog(null);}
  const receiptUrl=catalogueReceiptUrl(supplier,selected?.barcode);
  const canBlindReceive=access.receive;
  const canOpenProduct=!!user?.permissions.includes("products.read");
  function modal(){
    return <>{dialog?.type==="profile"&&access.editProfile&&<SupplierCatalogueProfile supplier={supplier} observed={dialog.observed} onClose={close} onSaved={()=>{close();setProfileHint(l("profileSaved"));toast.success(l("profileSaved"));refresh();}}/>}
      {dialog?.type==="import"&&access.import&&<SupplierImportDialog supplier={supplier} supplierName={name} initial={dialog.initial} canCost={access.cost} canEditProfile={access.editProfile} onClose={id=>{close();if(id&&id!==supplier)onChangeSupplier(id);}} onComplete={id=>{if(id===supplier)refresh();}}/>}</>;
  }
  return <>
    <InventoryActions><div className="crm-catalogue-rail">
      {access.import&&<button data-primary="true" onClick={openImport}>{l("importZip")}</button>}
      {!history&&<button onClick={()=>{setRecordOpen(true);if(!selected)setPendingPick("first");}}>{language==="it"?"Scheda listino":"Catalogue record"}</button>}
      {access.editProfile&&<button onClick={()=>setDialog({type:"profile"})}>{l("profile")}</button>}
      {access.history&&<Link to={supplierCatalogueUrl(supplier,!history)}>{history?l("browse"):l("history")}</Link>}
      {canBlindReceive&&<Link to={catalogueReceiptUrl(supplier)}>{l("receive")}</Link>}
      <button onClick={refresh}>{t("common.refresh")}</button>
      <Link to="/inventory/operations?section=suppliers">{t("inventoryOps.suppliers")}</Link>
    </div></InventoryActions>
    {profileHint&&<p className="crm-catalogue-note" role="status" data-kind="ok">{profileHint}</p>}
    {!history&&<Panel title={l("title")+" | "+name}>
      <div className="crm-catalogue-filters">
        <CatalogueField label={l("itemSearch")} full={false}><Input value={search} maxLength={120} onChange={e=>{setSearch(e.target.value);resetPage();}}/></CatalogueField>
        <CatalogueField label={l("group")}><select value={group} onChange={e=>{setGroup(e.target.value);resetPage();}}><option value="">{l("allGroups")}</option>{Object.keys(browsed.data?.summary?.groups??{}).sort().map(key=><option key={key} value={key}>{key}</option>)}{group&&!(group in (browsed.data?.summary?.groups??{}))&&<option value={group}>{group}</option>}</select></CatalogueField>
        <CatalogueField label={l("linkStatus")}><select value={linkStatus} onChange={e=>{setLinkStatus(e.target.value);resetPage();}}><option value="">{t("common.all")}</option><option value="catalogue_only">{l("catalogueOnly")}</option><option value="linked">{l("linked")}</option></select></CatalogueField>
      </div>
      {browsed.error&&<p role="alert">{translateError(browsed.error)}</p>}
      {browsed.loading&&<CrmLoading label={t("common.loading")}/>}
      {browsed.data?.summary&&<div className="crm-catalogue-cards"><Metric label={l("totalItems")} value={browsed.data.summary.total}/><Metric label={l("linked")} value={browsed.data.summary.linked}/><Metric label={l("catalogueOnly")} value={browsed.data.summary.catalogue_only}/><Metric label={l("count")} value={browsed.data.total}/></div>}
      <div className="crm-catalogue-table" aria-busy={browsed.loading}><table><thead><tr>
        {[l("barcode"),l("model"),l("colour"),l("group"),l("size"),l("bridge"),l("temple"),...(access.cost?[l("priceA"),l("priceB")]:[]),l("linkStatus")].map(label=><th key={label}>{label}</th>)}
      </tr></thead><tbody>{browsed.data?.data.map(item=><tr key={item.id} data-selected={item.id===itemId}>
        <td><button aria-pressed={item.id===itemId} onClick={()=>openRecord(item.id)}>{item.barcode}</button></td><td>{item.model}</td><td>{item.color}</td><td>{item.source_group}</td><td>{item.frame_size??"—"}</td><td>{item.bridge_size??"—"}</td><td>{item.temple_length??"—"}</td>{access.cost&&<><td>{item.price_a_raw??"—"}</td><td>{item.price_b_raw??"—"}</td></>}<td>{item.active===false?l("inactive"):item.product_id?l("linked"):l("catalogueOnly")}</td>
      </tr>)}</tbody></table></div>
      {!browsed.loading&&!browsed.error&&!browsed.data?.data.length&&<p role="status">{l("countZero")}</p>}
      <Pager page={page} last={browsed.data?.last_page??1} busy={browsed.loading} onChange={v=>{setPage(v);setItemId(null);}}/>
      {recordTab&&<div className="crm-catalogue-commands"><span>{language==="it"?"Filtro categoria attivo":"Category filter active"}</span><Button variant="outline" size="sm" onClick={resetPage}>{t("common.all")}</Button></div>}
      <Panel title={l("selectedItem")}>{selected?<><p><strong>{selected.name} | {selected.model} | {selected.color}</strong></p>
        <dl className="crm-catalogue-details">
          {Object.entries({[l("sourceKey")]:selected.source_key,[l("barcode")]:selected.barcode,[l("brandCode")]:selected.brand_code,[l("brand")]:selected.brand??l("noneMapped"),[l("sourceDate")]:selected.source_date,[l("category")]:readWarehouseCategory(selected.warehouse_category)?warehouseCategoryLabel(readWarehouseCategory(selected.warehouse_category) as Parameters<typeof warehouseCategoryLabel>[0],language):l("noneMapped"),[l("linkStatus")]:selected.product_id?l("linked"):l("catalogueOnly"),...(access.cost?{[l("priceA")]:selected.price_a_raw??"—",[l("priceB")]:selected.price_b_raw??"—",[l("mappedNet")]:mappedAmount(selected,"cost_minor",language),[l("mappedRetail")]:mappedAmount(selected,"retail_price_minor",language)}:{})}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {access.cost&&<p className="crm-catalogue-note" data-kind="warning">{l("rawNotice")}</p>}
        <div className="crm-catalogue-commands">{canOpenProduct&&selected.product_id&&<Link to={"/products/"+selected.product_id}>{l("openProduct")}</Link>}{access.receive&&selected.active!==false&&<Link data-primary="true" to={receiptUrl}>{l("startReceipt")}</Link>}</div>
      </>:<p>{l("selectItem")}</p>}</Panel>
    </Panel>}
    {history&&<Panel title={l("history")+" | "+name}>
      <CatalogueField label={l("status")}><select value={historyFilter} onChange={e=>{setHistoryFilter(e.target.value);resetPage();}}><option value="">{t("common.all")}</option>{["preview","committed","failed"].map(v=><option key={v} value={v}>{l(v)}</option>)}</select></CatalogueField>
      {revisions.error&&<p role="alert">{translateError(revisions.error)}</p>}
      {revisions.loading&&<CrmLoading label={t("common.loading")}/>}
      <div className="crm-catalogue-table"><table><thead><tr>{[l("fileDate"),l("fileName"),l("created"),l("updated"),l("unchanged"),l("issues"),l("status")].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{visibleRevisions.map(v=><tr key={v.id} data-selected={revisionId===v.id}><td><button aria-pressed={revisionId===v.id} onClick={()=>setRevisionId(v.id)}>{v.source_date}</button></td><td>{v.filename}</td><td>{v.counts?.created??"—"}</td><td>{v.counts?.updated??"—"}</td><td>{v.counts?.unchanged??"—"}</td><td>{(v.counts?.conflicts??0)+(v.counts?.price_exceptions??0)}</td><td>{["preview","committed","failed"].includes(v.status)?l(v.status):v.status}</td></tr>)}</tbody></table></div>
      {!revisions.loading&&!visibleRevisions.length&&<p role="status">{l("countZero")}</p>}
      <Pager page={page} last={revisions.data?.last_page??1} busy={revisions.loading} onChange={v=>{setPage(v);setRevisionId(null);}}/>
      <Panel title={l("details")}>{revision.loading&&<CrmLoading label={t("common.loading")}/>}
        {revision.error&&<p role="alert">{translateError(revision.error)}</p>}
        {historyBatch?<><ImportReport batch={historyBatch} canCost={access.cost} sample={false}/><div className="crm-catalogue-commands">{access.import&&historyBatch.status==="preview"&&<Button size="sm" onClick={()=>setDialog({type:"import",initial:historyBatch})}>{l("resumePreview")}</Button>}{access.editProfile&&<Button variant="outline" size="sm" onClick={()=>setDialog({type:"profile",observed:{groups:historyBatch.groups,brands:historyBatch.brands}})}>{l("profile")}</Button>}</div></>:!revision.loading&&<p>{l("selectRevision")}</p>}
      </Panel>
    </Panel>}
    {recordOpen&&!history?<SupplierCatalogueRecord item={selected} supplier={supplier} supplierName={name} activeGroup={recordTab} canCost={access.cost} canReceive={access.receive} canOpenProduct={canOpenProduct} canImport={access.import} canProfile={access.editProfile} canHistory={access.history} busy={browsed.loading} error={recordError||(browsed.error?translateError(browsed.error):undefined)} hasPrevious={recordIndex>0||page>1} hasNext={recordIndex+1<records.length||page<(browsed.data?.last_page??1)} onPrevious={()=>moveRecord(-1)} onNext={()=>moveRecord(1)} onGroup={chooseRecordGroup} onSearch={searchRecord} onClose={()=>setRecordOpen(false)} onImport={()=>setDialog({type:"import"})} onProfile={()=>setDialog({type:"profile"})} childActive={!!dialog}>{modal()}</SupplierCatalogueRecord>:modal()}
  </>;
}

function ImportReport({batch,canCost,sample=true}:{batch:CatalogueImport;canCost:boolean;sample?:boolean}) {
  const l=useCatText(); const {t,translateError,language}=useTranslation();
  const L=(en:string,it:string)=>language==="it"?it:en;
  const counts=batch.counts;
  const issues=reportedCatalogueIssues(batch,l("zeroPrice"));
  return <div className="crm-catalogue-body">
    <div className="crm-catalogue-cards"><Metric label={l("validEAN")} value={counts.valid_ean}/><Metric label={l("created")} value={counts.created}/><Metric label={l("updated")} value={counts.updated}/><Metric label={l("unchanged")} value={counts.unchanged}/><Metric label={l("conflicts")} value={counts.conflicts}/>{canCost&&<Metric label={l("priceIssues")} value={counts.price_exceptions}/>}<Metric label={l("count")} value={counts.total}/></div>
    <dl className="crm-catalogue-details"><div><dt>{l("sourceDate")}</dt><dd>{batch.source_date}</dd></div><div><dt>{l("fileName")}</dt><dd>{batch.filename}</dd></div><div><dt>{l("revision")}</dt><dd>#{batch.id}</dd></div><div><dt>{l("status")}</dt><dd>{["preview","committed","failed"].includes(batch.status)?l(batch.status):batch.status}</dd></div>{batch.created_by!=null&&<div><dt>{l("operator")}</dt><dd>#{batch.created_by}</dd></div>}{batch.created_at&&<div><dt>{l("createdAt")}</dt><dd>{batch.created_at}</dd></div>}{batch.committed_at&&<div><dt>{l("committedAt")}</dt><dd>{batch.committed_at}</dd></div>}<div><dt>{l("fileHash")}</dt><dd>{batch.hash}</dd></div>{canCost&&<><div><dt>{L("Skip purchase prices","Escludi prezzi acquisto")}</dt><dd>{batch.skip_purchase_prices?L("Yes","Sì"):L("No","No")}</dd></div><div><dt>{L("Skip retail prices","Escludi prezzi vendita")}</dt><dd>{batch.skip_retail_prices?L("Yes","Sì"):L("No","No")}</dd></div></>}</dl>
    {batch.status==="committed"&&counts.total>0&&<progress className="crm-catalogue-progress" value={counts.total} max={counts.total} aria-label={l("committed")}/>}
    {!!Object.keys(batch.groups??{}).length&&<p>{l("group")}: {Object.entries(batch.groups).map(([code,count])=>code+" ("+count+")").join(", ")}</p>}
    {sample&&!!batch.sample?.length&&<div className="crm-catalogue-table"><table><thead><tr>{[l("barcode"),l("model"),l("group"),l("colour"),...(canCost?[l("priceA"),l("priceB")]:[]),l("action"),...(canCost?[l("financialState")]:[])].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{batch.sample.map((item,i)=><tr key={item.id??item.barcode??i}><td>{item.barcode}</td><td>{item.model}</td><td>{item.source_group}</td><td>{item.color}</td>{canCost&&<><td>{item.price_a_raw??"—"}</td><td>{item.price_b_raw??"—"}</td></>}<td>{["create","update","unchanged","conflict"].includes(item.action)?l(item.action):item.action}</td>{canCost&&<td>{/^0+$/.test(item.price_a_raw??"")||/^0+$/.test(item.price_b_raw??"")?l("zeroPrice"):item.cost_minor!=null||item.retail_price_minor!=null?l("mapped"):l("noneMapped")}</td>}</tr>)}</tbody></table></div>}
    {!!issues.length&&<><div className="crm-catalogue-table"><table><thead><tr><th>{l("count")}</th><th>{l("barcode")}</th><th>{l("issues")}</th></tr></thead><tbody>{issues.map((issue,index)=><tr key={index}><td>{issue.row}</td><td>{issue.barcode??issue.source_key}</td><td>{translateError(issue.message)}</td></tr>)}</tbody></table></div><p>{l("issueSampleNotice")}</p><div className="crm-catalogue-commands"><Button size="sm" variant="outline" onClick={()=>exportIssues(batch,l("zeroPrice"))}>{l("issueDownload")}</Button></div></>}
    {canCost&&<p className="crm-catalogue-note" data-kind="warning">{l("pricePreview")}</p>}
    {counts.conflicts>0&&<p role="alert">{l("conflictsBlock")}</p>}
    {batch.status==="committed"&&<p role="status" className="crm-catalogue-note" data-kind="ok">{l("importedNotice")}</p>}
    <span className="sr-only">{t("catalogue.details")}</span>
  </div>;
}
function SupplierImportDialog({supplier,supplierName,initial,canCost,canEditProfile,onClose,onComplete}:{
  supplier?:number;supplierName?:string;initial?:CatalogueImport;canCost:boolean;canEditProfile:boolean;onClose:(supplier?:number)=>void;onComplete:(supplier:number)=>void;
}){
  const l=useCatText();const {t,language,translateError}=useTranslation(),L=(en:string,it:string)=>language==="it"?it:en;
  const [step,setStep]=useState<"intro"|"supplier"|"file"|"review"|"validation"|"result">(initial?initial.status==="committed"?"result":"validation":"intro");
  const [supplierId,setSupplierId]=useState<number|undefined>(supplier);
  const [supplierSearch,setSupplierSearch]=useState(""),[supplierPage,setSupplierPage]=useState(1);
  const [suppliers,setSuppliers]=useState<Record<number,Supplier>>({});
  const available=useApiResource<Page<Supplier>>(step==="supplier"?"/suppliers?"+new URLSearchParams({search:supplierSearch,kind:"supplier",active:"1",page:String(supplierPage),per_page:"100"}):null);
  useEffect(()=>{if(available.data)setSuppliers(old=>({...old,...Object.fromEntries(available.data!.data.map(item=>[item.id,item]))}));},[available.data]);
  const selectedName=supplierId?(suppliers[supplierId]?.name??(supplierId===supplier?supplierName:undefined)??"#"+supplierId):"";
  const [file,setFile]=useState<File|null>(null),[batch,setBatch]=useState<CatalogueImport|null>(initial??null);
  const [skipPurchase,setSkipPurchase]=useState(!!initial?.skip_purchase_prices),[skipRetail,setSkipRetail]=useState(!!initial?.skip_retail_prices);
  const [error,setError]=useState(""),[busy,setBusy]=useState<"analyse"|"commit"|null>(null),lock=useRef(false);
  const [alreadyImported,setAlreadyImported]=useState(false),[profileOpen,setProfileOpen]=useState(false);
  function close(){if(!lock.current&&!profileOpen)onClose(batch?.status==="committed"?supplierId:undefined);}
  async function analyse(){
    if(lock.current||!file||!supplierId)return;
    if(!/\.zip$/i.test(file.name)){setError(l("fileInvalid"));return;}
    lock.current=true;setBusy("analyse");setError("");setStep("validation");
    try{const body=new FormData();body.set("file",file);if(skipPurchase)body.set("skip_purchase_prices","1");if(skipRetail)body.set("skip_retail_prices","1");const next=await api.request<ApiEnvelope<CatalogueImport>>(cataloguePath(supplierId,"/imports/preview"),{method:"POST",body});setBatch(next.data);setAlreadyImported(next.data.status==="committed");if(next.data.status==="committed")setStep("result");onComplete(supplierId);}
    catch(e){setError(e instanceof Error?translateError(e.message):l("failedRequest"));setStep("review");}
    finally{lock.current=false;setBusy(null);}
  }
  async function commit(){
    if(lock.current||!supplierId||!batch||!canCommitCatalogue(batch))return;
    lock.current=true;setBusy("commit");setError("");
    try{const next=await api.request<ApiEnvelope<CatalogueImport>>(cataloguePath(supplierId,"/imports/"+batch.id+"/commit"),{method:"POST",body:JSON.stringify({})});setBatch(next.data);setStep("result");onComplete(supplierId);}
    catch(e){setError(e instanceof Error?translateError(e.message):l("failedRequest"));}
    finally{lock.current=false;setBusy(null);}
  }
  function back(){if(busy)return;setError("");if(step==="supplier")setStep("intro");else if(step==="file")setStep("supplier");else if(step==="review")setStep("file");else if(step==="validation"){setBatch(null);setAlreadyImported(false);setStep(file?"review":"file");}}
  const title=L("Import catalogue - barcode","Importazione listino - barcode");
  const check=(label:string,checked:boolean,change:(checked:boolean)=>void)=><label><input type="checkbox" checked={checked} onChange={e=>change(e.target.checked)} disabled={!!busy}/>{label}</label>;
  const policyText=(value:boolean)=>value?L("Yes - retain existing verified value","Sì - conserva il valore verificato"):L("No - apply verified supplier mapping","No - applica mappatura verificata");
  const policySummary=<><div><dt>{L("Do not import purchase prices","Non importare i prezzi di acquisto")}</dt><dd>{policyText(batch?!!batch.skip_purchase_prices:skipPurchase)}</dd></div><div><dt>{L("Do not import retail prices","Non importare i prezzi di vendita")}</dt><dd>{policyText(batch?!!batch.skip_retail_prices:skipRetail)}</dd></div></>;
  return <Dialog open onOpenChange={open=>!open&&close()}><DialogContent className="crm-catalogue crm-catalogue-dialog catalogue-wizard-dialog">
    <DialogHeader><DialogTitle>{L("Import Supplier Catalogue","Importa listino fornitore")}</DialogTitle><DialogDescription className="sr-only">{title}</DialogDescription></DialogHeader>
    <DialogBody className="catalogue-wizard-body"><div className="catalogue-wizard-art" aria-hidden="true">
      {[[FileArchive,L("Supplier ZIP","ZIP fornitore")],[ListChecks,L("Validate data","Convalida dati")],[FileCheck2,L("Catalogue import","Importa listino")],[PackageCheck,L("Stock unchanged","Giacenze invariate")]].map(([Icon,label],index)=>{const Graphic=Icon as typeof FileArchive;return <div key={index}><Graphic size={43} strokeWidth={1.3}/><strong>{label as string}</strong></div>;})}
    </div><section className="catalogue-wizard-page" aria-live="polite" aria-busy={!!busy}>
      <h2>{title}</h2>
      {step==="intro"&&<><p>{L("This function imports supplier catalogues for optical frames, sunglasses, ophthalmic lenses, contact lenses, solutions and accessories. Select the supplier and its original ZIP file.","Questa funzione importa i listini fornitori di montature, occhiali da sole, lenti oftalmiche, lenti a contatto, liquidi e accessori. Seleziona il fornitore e il file ZIP originale.")}</p><p>{l("uploadNotice")}</p><p>{L("Use the confirmed supplier format. This importer validates the supplied Articoli.dat structure; other formats require their own verified specification.","Usa il formato confermato del fornitore. Questa funzione convalida la struttura Articoli.dat fornita; gli altri formati richiedono una specifica verificata.")}</p><p className="catalogue-wizard-instruction">{L("Press Next to start the procedure, or Cancel to return to the catalogue.","Premi Avanti per iniziare la procedura, oppure Annulla per tornare al listino.")}</p></>}
      {step==="supplier"&&<><p>{L("Select the supplier from the supplier register. Check the company name carefully before continuing.","Seleziona il fornitore dall'anagrafica Fornitori. Controlla attentamente la ragione sociale prima di continuare.")}</p>
        <CatalogueField label={l("supplierSearch")}><Input value={supplierSearch} maxLength={100} onChange={e=>{setSupplierSearch(e.target.value);setSupplierPage(1);}}/></CatalogueField>
        <CatalogueField label={l("supplier")}><select aria-label={l("selectSupplier")} value={supplierId??""} onChange={e=>{setSupplierId(positiveId(e.target.value));setBatch(null);}}><option value="">{l("selectSupplier")}</option>{supplierId&&!available.data?.data.some(item=>item.id===supplierId)&&<option value={supplierId}>{selectedName}</option>}{available.data?.data.map(item=><option key={item.id} value={item.id}>{item.name} / {item.code}</option>)}</select></CatalogueField>
        {available.loading&&<CrmLoading label={t("common.loading")}/>}{available.error&&<p role="alert">{translateError(available.error)}</p>}
        {(available.data?.last_page??1)>1&&<Pager page={supplierPage} last={available.data?.last_page??1} busy={available.loading} onChange={setSupplierPage}/>}
        <label title={L("Separate supplier identity and secondary-supplier rules are not defined for this importer.","Le regole del fornitore secondario non sono definite per questa importazione.")}><input type="checkbox" disabled/>{L("Secondary supplier (not available)","Fornitore secondario (non disponibile)")}</label>
        <div className="catalogue-wizard-policies">{check(L("Do not import purchase prices","Non importare i prezzi di acquisto"),skipPurchase,setSkipPurchase)}{check(L("Do not import retail prices","Non importare i prezzi di vendita"),skipRetail,setSkipRetail)}<label title={L("Catalogue revisions retain earlier variants and audit history.","Le revisioni conservano le varianti precedenti e lo storico.")}><input type="checkbox" disabled/>{L("Delete current catalogue (not allowed)","Elimina listino attuale (non consentito)")}</label></div>
        <p className="catalogue-wizard-instruction">{L("Skipped prices preserve existing compatible verified reference values; new skipped mapped values remain blank. Raw source data is retained.","I prezzi esclusi conservano i valori verificati compatibili esistenti; i nuovi valori mappati esclusi rimangono vuoti. I dati grezzi vengono conservati.")}</p>
      </>}
      {step==="file"&&<><p>{L("Use Browse to select the original supplier ZIP. The server extracts and validates Articoli.dat automatically.","Usa Sfoglia per selezionare lo ZIP originale del fornitore. Il server estrae e convalida Articoli.dat automaticamente.")}</p><div className="catalogue-wizard-file"><CatalogueField label={l("uploadFile")}><Input type="file" accept=".zip,application/zip" onChange={e=>{setFile(e.target.files?.[0]??null);setBatch(null);setError("");}}/></CatalogueField><p>{file?.name??""}</p></div><p>{l("sourceFormat")}</p><p className="catalogue-wizard-instruction">{L("Press Back to change the supplier, Next to check the selected settings, or Cancel to return.","Premi Indietro per cambiare il fornitore, Avanti per verificare le impostazioni, oppure Annulla per tornare al listino.")}</p></>}
      {step==="review"&&<><p>{L("Review the selected settings before processing the supplier file.","Controlla le impostazioni selezionate prima di elaborare il file fornitore.")}</p><dl className="catalogue-wizard-review"><div><dt>{l("supplier")}</dt><dd>{selectedName}</dd></div><div><dt>{l("sourceProfile")}</dt><dd>{l("sourceFormat")}</dd></div><div><dt>{l("fileName")}</dt><dd>{file?.name}</dd></div>{policySummary}</dl><p className="catalogue-wizard-instruction">{L("Process analyses the file without moving stock. Confirm only after reviewing the validated import preview.","Elabora analizza il file senza movimentare il magazzino. Conferma solo dopo aver verificato l'anteprima convalidata.")}</p></>}
      {(step==="validation"||step==="result")&&<>
        <div className="catalogue-wizard-progress"><label>{busy==="analyse"?l("analysing"):L("Data validation","Convalida dati")}<progress aria-label={L("Data validation progress","Avanzamento convalida dati")} {...(batch?{value:1,max:1}:{})}/></label><label>{busy==="commit"?l("committing"):L("Catalogue import","Importazione listino")}<progress aria-label={L("Catalogue import progress","Avanzamento importazione listino")} {...(busy==="commit"?{}:{value:batch?.status==="committed"?1:0,max:1})}/></label>{busy&&<p role="status">{l("processing")}</p>}</div>
        {batch&&<><dl className="catalogue-wizard-review catalogue-wizard-policy-summary">{policySummary}</dl><ImportReport batch={batch} canCost={canCost}/>{batch.status==="preview"&&<p className="crm-catalogue-note">{l("reviewNotice")}</p>}{alreadyImported&&<p role="status">{l("alreadyImported")}</p>}</>}
      </>}
      {error&&<p role="alert">{error}</p>}
    </section></DialogBody>
    <DialogFooter className="catalogue-wizard-footer">
      {step!=="result"&&<Button variant="outline" size="sm" disabled={step==="intro"||!!busy} onClick={back}>{L("<< Back","<< Indietro")}</Button>}
      {step==="intro"&&<Button size="sm" onClick={()=>setStep("supplier")}>{L("Next >>","Avanti >>")}</Button>}
      {step==="supplier"&&<Button size="sm" disabled={!supplierId||available.loading||!!available.error} onClick={()=>setStep("file")}>{L("Next >>","Avanti >>")}</Button>}
      {step==="file"&&<Button size="sm" disabled={!file} onClick={()=>{if(file&&!/\.zip$/i.test(file.name)){setError(l("fileInvalid"));return;}setError("");setStep("review");}}>{L("Next >>","Avanti >>")}</Button>}
      {step==="review"&&<Button size="sm" disabled={!file||!!busy} onClick={()=>void analyse()}>{l("analyse")}</Button>}
      {step==="validation"&&batch&&canEditProfile&&batch.status==="preview"&&<Button variant="outline" size="sm" disabled={!!busy} onClick={()=>setProfileOpen(true)}>{l("profile")}</Button>}
      {step==="validation"&&batch&&<Button size="sm" disabled={!!busy||!canCommitCatalogue(batch)} onClick={()=>void commit()}>{l("confirmImport")}</Button>}
      <Button variant="outline" size="sm" disabled={!!busy} onClick={close}>{step==="result"?t("common.close"):t("common.cancel")}</Button>
    </DialogFooter>
    {profileOpen&&supplierId&&<SupplierCatalogueProfile supplier={supplierId} observed={batch?{groups:batch.groups,brands:batch.brands}:undefined} onClose={()=>setProfileOpen(false)} onSaved={()=>{setProfileOpen(false);setBatch(null);setAlreadyImported(false);setStep(file?"review":"file");toast.success(l("profileSaved"));}}/>}
  </DialogContent></Dialog>;
}
