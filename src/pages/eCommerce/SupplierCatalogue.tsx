import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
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
import { catalogueAccess, cataloguePath, catalogueReceiptUrl, supplierCatalogueUrl, positiveId, canCommitCatalogue, catalogueIssuesCsv, reportedCatalogueIssues, type CatalogueItem, type CatalogueImport } from "./supplier-catalogue";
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
    {supplier ? <SupplierWorkspace key={supplier+":"+history} supplier={supplier} name={selectedSupplier?.name??"#"+supplier} history={history} access={access}/> :
      <><p className="crm-catalogue-note">{l("supplierPrompt")}</p><InventoryActions><div className="crm-catalogue-rail"><Link to="/inventory/operations?section=suppliers">{t("inventoryOps.suppliers")}</Link></div></InventoryActions></>}
  </div>;
}

function SupplierWorkspace({supplier,name,history,access}:{supplier:number;name:string;history:boolean;access:ReturnType<typeof catalogueAccess>}) {
  const {user}=useSession(),{t,language,translateError}=useTranslation(),l=useCatText();
  const [search,setSearch]=useState(""),[group,setGroup]=useState(""),[linkStatus,setLinkStatus]=useState(""),[page,setPage]=useState(1);
  const [revisionId,setRevisionId]=useState<number|null>(null),[itemId,setItemId]=useState<number|null>(null);
  const [historyFilter,setHistoryFilter]=useState("");
  const [dialog,setDialog]=useState<DialogState>(null);
  const [profileHint,setProfileHint]=useState("");
  const base=cataloguePath(supplier);
  const browsed=useApiResource<Browse>(!history?base+"?"+new URLSearchParams({page:String(page),search,group,link_status:linkStatus}):null);
  const revisions=useApiResource<Page<CatalogueImport>>(history?base+"/imports?"+new URLSearchParams({page:String(page),...(historyFilter?{status:historyFilter}:{})}):null);
  const revision=useApiResource<ApiEnvelope<CatalogueImport>>(history&&revisionId?base+"/imports/"+revisionId:null);
  const selected=browsed.data?.data.find(item=>item.id===itemId);
  const historyBatch=revision.data?.data;
  const visibleRevisions=revisions.data?.data??[];
  function resetPage(){setPage(1);setItemId(null);setRevisionId(null);}
  function refresh(){browsed.reload();revisions.reload();if(revisionId)revision.reload();}
  function close(){setDialog(null);}
  const receiptUrl=catalogueReceiptUrl(supplier,selected?.barcode);
  const canBlindReceive=access.receive;
  const canOpenProduct=!!user?.permissions.includes("products.read");
  return <>
    <InventoryActions><div className="crm-catalogue-rail">
      {access.import&&<button data-primary="true" onClick={()=>setDialog({type:"import"})}>{l("importZip")}</button>}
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
        <td><button aria-pressed={item.id===itemId} onClick={()=>setItemId(item.id)}>{item.barcode}</button></td><td>{item.model}</td><td>{item.color}</td><td>{item.source_group}</td><td>{item.frame_size??"—"}</td><td>{item.bridge_size??"—"}</td><td>{item.temple_length??"—"}</td>{access.cost&&<><td>{item.price_a_raw??"—"}</td><td>{item.price_b_raw??"—"}</td></>}<td>{item.active===false?l("inactive"):item.product_id?l("linked"):l("catalogueOnly")}</td>
      </tr>)}</tbody></table></div>
      {!browsed.loading&&!browsed.error&&!browsed.data?.data.length&&<p role="status">{l("countZero")}</p>}
      <Pager page={page} last={browsed.data?.last_page??1} busy={browsed.loading} onChange={v=>{setPage(v);setItemId(null);}}/>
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
    {dialog?.type==="profile"&&access.editProfile&&<SupplierCatalogueProfile supplier={supplier} observed={dialog.observed} onClose={close} onSaved={()=>{close();setProfileHint(l("profileSaved"));toast.success(l("profileSaved"));refresh();}}/>}
    {dialog?.type==="import"&&access.import&&<SupplierImportDialog supplier={supplier} supplierName={name} initial={dialog.initial} canCost={access.cost} canEditProfile={access.editProfile} onClose={close} onComplete={refresh} onOpenProfile={batch=>setDialog({type:"profile",observed:{groups:batch.groups,brands:batch.brands}})}/>}
  </>;
}

function ImportReport({batch,canCost,sample=true}:{batch:CatalogueImport;canCost:boolean;sample?:boolean}) {
  const l=useCatText(); const {t,translateError}=useTranslation();
  const counts=batch.counts;
  const issues=reportedCatalogueIssues(batch,l("zeroPrice"));
  return <div className="crm-catalogue-body">
    <div className="crm-catalogue-cards"><Metric label={l("validEAN")} value={counts.valid_ean}/><Metric label={l("created")} value={counts.created}/><Metric label={l("updated")} value={counts.updated}/><Metric label={l("unchanged")} value={counts.unchanged}/><Metric label={l("conflicts")} value={counts.conflicts}/>{canCost&&<Metric label={l("priceIssues")} value={counts.price_exceptions}/>}<Metric label={l("count")} value={counts.total}/></div>
    <dl className="crm-catalogue-details"><div><dt>{l("sourceDate")}</dt><dd>{batch.source_date}</dd></div><div><dt>{l("fileName")}</dt><dd>{batch.filename}</dd></div><div><dt>{l("revision")}</dt><dd>#{batch.id}</dd></div><div><dt>{l("status")}</dt><dd>{["preview","committed","failed"].includes(batch.status)?l(batch.status):batch.status}</dd></div>{batch.created_by!=null&&<div><dt>{l("operator")}</dt><dd>#{batch.created_by}</dd></div>}{batch.created_at&&<div><dt>{l("createdAt")}</dt><dd>{batch.created_at}</dd></div>}{batch.committed_at&&<div><dt>{l("committedAt")}</dt><dd>{batch.committed_at}</dd></div>}<div><dt>{l("fileHash")}</dt><dd>{batch.hash}</dd></div></dl>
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
function SupplierImportDialog({supplier,supplierName,initial,canCost,canEditProfile,onClose,onComplete,onOpenProfile}:{
  supplier:number;supplierName:string;initial?:CatalogueImport;canCost:boolean;canEditProfile:boolean;onClose:()=>void;onComplete:()=>void;onOpenProfile:(batch:CatalogueImport)=>void;
}){
  const l=useCatText();const {t,translateError}=useTranslation();
  const [file,setFile]=useState<File|null>(null),[batch,setBatch]=useState<CatalogueImport|null>(initial??null);
  const [error,setError]=useState(""),[busy,setBusy]=useState<"analyse"|"commit"|null>(null),lock=useRef(false);
  const [alreadyImported,setAlreadyImported]=useState(false);
  const base=cataloguePath(supplier);
  async function analyse(){
    if(lock.current||!file)return;
    if(!/\.zip$/i.test(file.name)){setError(l("fileInvalid"));return;}
    lock.current=true;setBusy("analyse");setError("");
    try{const body=new FormData();body.set("file",file);const next=await api.request<ApiEnvelope<CatalogueImport>>(base+"/imports/preview",{method:"POST",body});setBatch(next.data);setAlreadyImported(next.data.status==="committed");onComplete();}
    catch(e){setError(e instanceof Error?translateError(e.message):l("failedRequest"));}
    finally{lock.current=false;setBusy(null);}
  }
  async function commit(){
    if(lock.current||!batch||!canCommitCatalogue(batch))return;
    lock.current=true;setBusy("commit");setError("");
    try{const next=await api.request<ApiEnvelope<CatalogueImport>>(base+"/imports/"+batch.id+"/commit",{method:"POST",body:JSON.stringify({})});setBatch(next.data);onComplete();}
    catch(e){setError(e instanceof Error?translateError(e.message):l("failedRequest"));}
    finally{lock.current=false;setBusy(null);}
  }
  return <Dialog open onOpenChange={open=>!open&&!lock.current&&onClose()}><DialogContent className="crm-catalogue-dialog crm-catalogue">
    <DialogHeader><DialogTitle>{l("importTitle")}</DialogTitle><DialogDescription>{batch?.status==="committed"?l("resultStage"):batch?l("previewStage"):l("uploadStage")}</DialogDescription></DialogHeader>
    <DialogBody>
      <CatalogueField label={l("supplier")}><Input value={supplierName} readOnly/></CatalogueField>
      {!batch&&<>
        <div className="crm-catalogue-file"><CatalogueField label={l("uploadFile")}><Input type="file" accept=".zip,application/zip" disabled={!!busy} onChange={e=>{setFile(e.target.files?.[0]??null);setError("");}}/></CatalogueField><p>{l("sourceFormat")}</p></div>
        <p className="crm-catalogue-note" data-kind="ok">{l("uploadNotice")}</p>
      </>}
      {busy&&<div className="crm-catalogue-note"><CrmLoading label={busy==="analyse"?l("analysing"):l("committing")}/><progress className="crm-catalogue-progress" aria-label={l("processing")}/><p>{l("processing")}</p></div>}
      {batch&&<><ImportReport batch={batch} canCost={canCost}/>{batch.status==="preview"&&<p className="crm-catalogue-note">{l("reviewNotice")}</p>}{alreadyImported&&<p role="status">{l("alreadyImported")}</p>}</>}
      {error&&<p role="alert">{error}</p>}
    </DialogBody>
    <DialogFooter>
      <Button variant="outline" size="sm" disabled={!!busy} onClick={onClose}>{t("common.close")}</Button>
      {batch&&batch.status!=="committed"&&<Button variant="outline" size="sm" disabled={!!busy} onClick={()=>{setBatch(null);setError("");}}>{t("common.back")}</Button>}
      {batch&&canEditProfile&&batch.status==="preview"&&<Button variant="outline" size="sm" disabled={!!busy} onClick={()=>onOpenProfile(batch)}>{l("profile")}</Button>}
      {!batch&&<Button size="sm" disabled={!file||!!busy} onClick={()=>void analyse()}>{l("analyse")}</Button>}
      {batch&&batch.status!=="committed"&&<Button size="sm" disabled={!!busy||!canCommitCatalogue(batch)} onClick={()=>void commit()}>{l("confirmImport")}</Button>}
    </DialogFooter>
  </DialogContent></Dialog>;
}
