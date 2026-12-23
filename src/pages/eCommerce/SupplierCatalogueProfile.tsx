import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CrmLoading } from "@/components/ui/crm-loading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiResource } from "@/hooks/use-api-resource";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { Category } from "../../../../contracts/commerce";
import { warehouseCategories, warehouseCategoryLabel, readWarehouseCategory } from "./warehouse-product";
import { cataloguePath, catalogueGroups, priceMappingValid, type CatalogueProfile, type CatalogueProfileResponse, type CataloguePrices, type CatalogueGroup, type PriceField, type VatBasis } from "./supplier-catalogue";

export function CatalogueField({ label, children, full }: { label: string; children: ReactNode; full?: boolean }) {
  return <label className={full ? "full" : undefined}><span>{label}</span>{children}</label>;
}
type GroupRow = CatalogueGroup & { code: string };
type BrandRow = { code: string; name: string };
export function SupplierCatalogueProfile({ supplier, onClose, onSaved, observed }: {
  supplier: number; onClose: () => void; onSaved: () => void; observed?: { groups: Record<string,number>; brands?: Record<string,number> };
}) {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const profile = useApiResource<CatalogueProfileResponse>(cataloguePath(supplier, "/profile"));
  const code = (user?.shop as { currency?: string | null } | undefined)?.currency ?? "";
  return <>{profile.data ? <ProfileEditor model={profile.data} supplier={supplier} shopCurrency={code} observed={observed} onClose={onClose} onSaved={onSaved}/> :
    <Dialog open onOpenChange={open=>!open&&onClose()}><DialogContent className="crm-catalogue-dialog"><DialogHeader><DialogTitle>{t("catalogue.profileTitle")}</DialogTitle><DialogDescription>{t("catalogue.profileNotice")}</DialogDescription></DialogHeader><DialogBody>{profile.error ? <><p role="alert">{translateError(profile.error)}</p><Button onClick={profile.reload}>{t("common.retry")}</Button></> : <CrmLoading label={t("common.loading")} variant="panel"/>}</DialogBody><DialogFooter><Button variant="outline" onClick={onClose}>{t("common.close")}</Button></DialogFooter></DialogContent></Dialog>}</>;
}
function ProfileEditor({ supplier, model, shopCurrency, observed, onClose, onSaved }: {
  supplier:number; model:CatalogueProfileResponse; shopCurrency:string; observed?: { groups:Record<string,number>; brands?:Record<string,number> }; onClose:()=>void; onSaved:()=>void;
}) {
  const { t, language, translateError } = useTranslation();
  const { user } = useSession();
  const suggestions = {...catalogueGroups,...model.suggested_groups};
  const initial = model.data;
  const [groups,setGroups] = useState<GroupRow[]>(()=>Array.from(new Set([...Object.keys(suggestions), ...Object.keys(initial.groups ?? {}), ...Object.keys(observed?.groups ?? {})])).map(code=>({code,warehouse_category:initial.groups?.[code]?.warehouse_category ?? "",category_id:initial.groups?.[code]?.category_id ?? null})));
  const [brands,setBrands] = useState<BrandRow[]>(()=>Array.from(new Set([...Object.keys(model.suggested_brands ?? {}), ...Object.keys(observed?.brands ?? {}), ...Object.keys(initial.brands ?? {})])).sort().map(code=>({code,name:initial.brands?.[code]??""})));
  const [newGroup,setNewGroup] = useState("");
  const [newBrand,setNewBrand] = useState("");
  const [prices,setPrices] = useState<CataloguePrices>(initial.prices??{currency:shopCurrency,scale:2,cost_field:null,retail_field:null,cost_vat_basis:null,retail_vat_basis:null,vat_basis_points:null,evidence:""});
  const [verify,setVerify] = useState(!!(initial.prices?.cost_field||initial.prices?.retail_field));
  const [catPage,setCatPage] = useState(1);
  const [categorySearch,setCategorySearch] = useState("");
  const [categoryCache,setCategoryCache] = useState<Record<number,Category>>({});
  const canProducts=user?.permissions.includes("products.read");
  const categories = useApiResource<Page<Category>>(canProducts?"/product-categories?"+new URLSearchParams({status:"active",page:String(catPage),search:categorySearch,per_page:"100"}):null);
  useEffect(()=>{if(categories.data){setCategoryCache(old=>({...old,...Object.fromEntries(categories.data!.data.map(c=>[c.id,c]))}));}},[categories.data]);
  const [busy,setBusy] = useState(false),lock=useRef(false),[error,setError]=useState("");
  const changeGroup=(i:number,p:Partial<GroupRow>)=>setGroups(v=>v.map((row,index)=>index===i?{...row,...p}:row));
  const updatePrice=<K extends keyof CataloguePrices>(key:K,value:CataloguePrices[K])=>setPrices(v=>({...v,[key]:value}));
  const mapped=groups.filter(g=>g.warehouse_category||g.category_id);
  const validGroups=mapped.every(g=>!!readWarehouseCategory(g.warehouse_category)&&!!g.category_id);
  const validPricing=!verify||((!!prices.cost_field||!!prices.retail_field)&&priceMappingValid(prices));
  const save=async()=>{
    if(lock.current||!validGroups||!validPricing)return;
    lock.current=true;setBusy(true);setError("");
    try {
      const fields:CatalogueProfile={version:initial.version,groups:Object.fromEntries(mapped.map(({code,warehouse_category,category_id})=>[code,{warehouse_category,category_id}])),
        brands:Object.fromEntries(brands.filter(b=>b.name.trim()).map(b=>[b.code,b.name.trim()])),prices:verify?prices:null};
      await api.request(cataloguePath(supplier,"/profile"),{method:"PUT",body:JSON.stringify(fields)});
      onSaved();
    } catch(e){setError(e instanceof Error?translateError(e.message):t("catalogue.failedRequest"));}
    finally{lock.current=false;setBusy(false);}
  };
  return <Dialog open onOpenChange={open=>!open&&!lock.current&&onClose()}>
    <DialogContent className="crm-catalogue-dialog crm-catalogue">
      <DialogHeader><DialogTitle>{t("catalogue.profileTitle")}</DialogTitle><DialogDescription>{t("catalogue.profileNotice")}</DialogDescription></DialogHeader>
      <DialogBody>
        <div className="crm-catalogue-note">{t("catalogue.sourceProfile")}: {t("catalogue.sourceFormat")}</div>
        <section className="crm-catalogue-pane"><h3 className="crm-catalogue-band">{t("catalogue.group")}</h3><div className="crm-catalogue-body">
          <div className="crm-catalogue-commands"><Button variant="outline" size="sm" onClick={()=>setGroups(rows=>rows.map(r=>({...r,warehouse_category:r.warehouse_category||suggestions[r.code]||""})))} disabled={busy}>{t("catalogue.applySuggestions")}</Button><span>{t("catalogue.suggestedGroups")}</span></div>
          <div className="crm-catalogue-fields"><CatalogueField label={t("products.searchCategories")}><Input value={categorySearch} disabled={busy||!canProducts} onChange={e=>{setCategorySearch(e.target.value);setCatPage(1);}} /></CatalogueField>
          <div className="crm-catalogue-commands"><Button variant="outline" size="sm" disabled={busy||categories.loading||catPage===1} onClick={()=>setCatPage(p=>p-1)}>{t("common.previous")}</Button><span>{catPage}/{categories.data?.last_page??1}</span><Button variant="outline" size="sm" disabled={busy||categories.loading||catPage>=(categories.data?.last_page??1)} onClick={()=>setCatPage(p=>p+1)}>{t("common.next")}</Button></div></div>
          {categories.error&&<p role="alert">{translateError(categories.error)}</p>}
          <div className="crm-catalogue-table"><table><thead><tr><th>{t("catalogue.group")}</th><th>{t("catalogue.category")}</th><th>{t("catalogue.localCategory")}</th></tr></thead><tbody>
            {groups.map((row,i)=><tr key={row.code}><td>{row.code}{observed?.groups[row.code]!==undefined&&<> ({observed.groups[row.code]})</>}</td>
              <td><select aria-label={t("catalogue.category")+" "+row.code} value={row.warehouse_category} disabled={busy} onChange={e=>changeGroup(i,{warehouse_category:e.target.value,...(!e.target.value?{category_id:null}:{})})}><option value="">{t("catalogue.noneMapped")}</option>{warehouseCategories.map(cat=><option key={cat} value={cat}>{warehouseCategoryLabel(cat,language)}</option>)}</select></td>
              <td><select aria-label={t("catalogue.localCategory")+" "+row.code} value={row.category_id??""} onChange={e=>changeGroup(i,{category_id:e.target.value?Number(e.target.value):null})} disabled={busy||!row.warehouse_category||!canProducts}><option value="">{t("catalogue.noneMapped")}</option>{row.category_id&&!categoryCache[row.category_id]&&<option value={row.category_id}>#{row.category_id}</option>}{Object.values(categoryCache).sort((a,b)=>a.name.localeCompare(b.name)).map(cat=><option key={cat.id} value={cat.id}>{cat.name}</option>)}</select></td></tr>)}
          </tbody></table></div>
          <div className="crm-catalogue-fields"><CatalogueField label={t("catalogue.sourceCode")}><Input value={newGroup} maxLength={7} onChange={e=>setNewGroup(e.target.value.toUpperCase())}/></CatalogueField><div className="crm-catalogue-commands"><Button variant="outline" size="sm" disabled={busy||!newGroup.trim()||groups.some(r=>r.code===newGroup.trim())} onClick={()=>{setGroups(v=>[...v,{code:newGroup.trim(),warehouse_category:"",category_id:null}]);setNewGroup("");}}>{t("catalogue.addGroup")}</Button></div></div>
        </div></section>
        <section className="crm-catalogue-pane"><h3 className="crm-catalogue-band">{t("catalogue.brandMapping")}</h3><div className="crm-catalogue-body">
          <div className="crm-catalogue-table crm-catalogue-brand-table"><table><thead><tr><th>{t("catalogue.brandCode")}</th><th>{t("catalogue.brandName")}</th></tr></thead><tbody>{brands.map((row,i)=><tr key={row.code}><td>{row.code}</td><td><Input aria-label={t("catalogue.brandName")+" "+row.code} value={row.name} maxLength={100} disabled={busy} placeholder={t("catalogue.noneMapped")} onChange={e=>setBrands(v=>v.map((r,index)=>index===i?{...r,name:e.target.value}:r))}/></td></tr>)}</tbody></table></div>
          <div className="crm-catalogue-fields"><CatalogueField label={t("catalogue.brandCode")}><Input value={newBrand} maxLength={6} onChange={e=>setNewBrand(e.target.value.toUpperCase())}/></CatalogueField><div className="crm-catalogue-commands"><Button variant="outline" size="sm" disabled={busy||!newBrand.trim()||brands.some(r=>r.code===newBrand.trim())} onClick={()=>{setBrands(v=>[...v,{code:newBrand.trim(),name:""}]);setNewBrand("");}}>{t("catalogue.addBrand")}</Button></div></div>
        </div></section>
        <section className="crm-catalogue-pane"><h3 className="crm-catalogue-band">{t("catalogue.pricing")}</h3><div className="crm-catalogue-body"><p className="crm-catalogue-note" data-kind="warning">{t("catalogue.financialNotice")}</p>
          <div><label><input type="checkbox" checked={!verify} disabled={busy} onChange={e=>setVerify(!e.target.checked)}/> {t("catalogue.noPricing")}</label></div>
          {verify&&<fieldset className="crm-catalogue-fields" disabled={busy}>
            <CatalogueField label={t("catalogue.currency")}><Input value={prices.currency} maxLength={3} onChange={e=>updatePrice("currency",e.target.value.toUpperCase())}/></CatalogueField>
            <CatalogueField label={t("catalogue.decimals")}><Input type="number" min="0" max="4" step="1" value={Number.isFinite(prices.scale)?prices.scale:""} onChange={e=>updatePrice("scale",e.target.value===""?NaN:Number(e.target.value))}/></CatalogueField>
            {(["cost","retail"] as const).map(kind=><CatalogueField key={kind+"field"} label={t(kind==="cost"?"catalogue.costField":"catalogue.retailField")}><select value={prices[kind==="cost"?"cost_field":"retail_field"]??""} onChange={e=>updatePrice(kind==="cost"?"cost_field":"retail_field",(e.target.value||null) as PriceField)}><option value="">{t("catalogue.noneMapped")}</option><option value="A">A</option><option value="B">B</option></select></CatalogueField>)}
            {(["cost","retail"] as const).map(kind=><CatalogueField key={kind+"basis"} label={t(kind==="cost"?"catalogue.costBasis":"catalogue.retailBasis")}><select value={prices[kind==="cost"?"cost_vat_basis":"retail_vat_basis"]??""} onChange={e=>updatePrice(kind==="cost"?"cost_vat_basis":"retail_vat_basis",(e.target.value||null) as VatBasis)}><option value="">{t("catalogue.noneMapped")}</option><option value="net">{t("catalogue.net")}</option><option value="gross">{t("catalogue.gross")}</option></select></CatalogueField>)}
            <CatalogueField label={t("catalogue.vat")}><Input type="number" min="0" max="100" step=".01" value={prices.vat_basis_points===null?"":prices.vat_basis_points/100} onChange={e=>updatePrice("vat_basis_points",e.target.value===""?null:Math.round(Number(e.target.value)*100))}/></CatalogueField>
            <CatalogueField label={t("catalogue.evidence")} full><textarea value={prices.evidence} maxLength={1000} onChange={e=>updatePrice("evidence",e.target.value)} /></CatalogueField>
          </fieldset>}
        </div></section>
        {!validGroups&&<p className="crm-catalogue-note" data-kind="warning">{t("catalogue.invalidGroup")}</p>}
        {!validPricing&&<p className="crm-catalogue-note" data-kind="warning">{t("catalogue.invalidMapping")}</p>}
        {error&&<p role="alert">{error}</p>}
      </DialogBody>
      <DialogFooter><Button variant="outline" size="sm" disabled={busy} onClick={onClose}>{t("common.close")}</Button><Button size="sm" disabled={busy||!validGroups||!validPricing} onClick={()=>void save()}>{t("catalogue.saveProfile")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
