import { type ReactNode, useState } from "react";
import { Paging } from "./catalog-shared";
import type { Batch } from "./procurement-workbench-shared";
import { Link } from "react-router-dom";
import { useSession,api } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { money } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import type { WarehouseBalance } from "./Inventory";
import { warehouseDate } from "./Inventory";
import { warehouseProductMetrics } from "./warehouse-record";
import { readWarehouseCategory,warehouseFields,warehouseFieldLabel,warehouseCategoryLabel, type WarehouseProduct } from "./warehouse-product";
import "./warehouse-product-record.css";

export type WarehouseRecordTab="images"|"summary"|"supplier"|"stock"|"lots"|"orders"|"locations"|"variants"|"vista"|"status"|"warranty"|"reservations";
export function WarehouseRecordFields({product:p,refreshToken}:{product:WarehouseProduct;refreshToken:number}){
  const {language,t,translateError}=useTranslation(),{user}=useSession();
  const l=(en:string,it:string)=>language==="it"?it:en;
  const has=(permission:string)=>user?.permissions.includes(permission)===true;
  const cost=has("financial.cost"), margin=cost&&has("financial.margin"), stock=has("stock.read");
  const category=readWarehouseCategory(p.warehouse_category);
  const a=p.warehouse_attributes??{};
  const path=stock?"/warehouse/balances?"+new URLSearchParams({search:p.sku}):null;
  const snapshots=useApiResource(path,refreshToken,loadWarehouseBalances);
  const metrics=snapshots.data&&!snapshots.error?warehouseProductMetrics(p.id,snapshots.data):null;
  const aggregate=p.balances?.length ? p.balances.reduce((s,b)=>({onHand:s.onHand+b.on_hand,reserved:s.reserved+b.reserved,available:s.available+b.available}),{onHand:0,reserved:0,available:0}):p.balance?{onHand:p.balance.on_hand,reserved:p.balance.reserved,available:p.balance.available}:null;
  const onHand=stock?(metrics?.onHand??aggregate?.onHand):null, reserved=stock?(metrics?.reserved??aggregate?.reserved):null, available=stock?(metrics?.available??aggregate?.available):null;
  const amount=(n?:number|null)=>n==null?null:money({...p,price_minor:n});
  const percent=(n?:number|string|null)=>n==null?null:String(n)+"%";
  const date=(iso?:string|null)=>warehouseDate(iso,language,user?.shop?.timezone);
  const field=(label:string,value:ReactNode,red=false)=><div key={label} className={"warehouse-record-field"+(red?" warehouse-record-emphasis":"")}><span>{label}</span><output>{value==null||value===""?t("common.dash"):value}</output></div>;
  const row=(cells:ReactNode[],size="")=><div className={"warehouse-record-row "+size}>{cells}</div>;
  const frame=category==="optical_frames"||category==="sunglasses";
  const optical=warehouseFields(category).filter(key=>key!=="notes"&&key!=="manufacturer"&&!(frame&&["frame_size","bridge_size","temple_length","gender","mounting_type","lens_colour","colour_code"].includes(key)));
  return <section className="warehouse-record-fields" aria-label={l("Product record","Scheda articolo")}>
    {row([field(l("Barcode","Codice a barre"),p.barcode),field("SKU",p.sku),field(l("Internal barcode","Barcode interno"),p.internal_barcode),field(l("Internal code","Codice interno"),p.internal_code),field(l("Category","Categoria"),category?warehouseCategoryLabel(category,language):p.category?.name)],"warehouse-record-identity")}
    {row([field(l("Supplier","Fornitore"),p.supplier?.name),field(l("Brand","Marca"),p.brand),field(l("Collection / line","Collezione / linea"),p.product_line),field(l("Model","Modello"),p.model),field(l("Colour","Colore"),a.colour_code||p.color)],"warehouse-record-business")}
    {frame&&row([field(l("Size","Calibro"),a.frame_size),field(l("Bridge","Ponte"),a.bridge_size),field(l("Temple","Asta"),a.temple_length),field(l("Material","Materiale"),p.material),field(l("Lens colour","Colore lente"),a.lens_colour),field(l("Gender","Genere"),a.gender),field(l("Mounting","Montaggio"),a.mounting_type),field(l("Manufacturer","Produttore"),a.manufacturer)],"warehouse-record-frame")}
    {!frame&&row([field(l("Material","Materiale"),p.material),field(l("Manufacturer","Produttore"),a.manufacturer),...optical.slice(0,8).map(k=>field(warehouseFieldLabel(k,language),a[k]))],"warehouse-record-technical")}
    {row([field(l("On hand","Giacenza"),onHand),field(l("Incoming","In arrivo"),metrics?.incoming),field(l("Reserved","Prenotato"),reserved),field(l("Net sold (month)","Venduto netto (mese)"),metrics?.netSold),field(l("Last purchase","Ultimo acquisto"),date(metrics?.lastPurchase)),field(l("Last sale","Ultima vendita"),date(metrics?.lastSale)),field(l("Status","Stato"),t("status."+p.status)),field(l("Available","Disponibile"),available,true)],"warehouse-record-stock")}
    {row([...(cost?[field(l("List cost","Listino acquisto"),amount(p.supplier_list_price_minor)),field(l("Purchase price","Prezzo acquisto"),amount(p.cost_minor)),field(l("Average cost","Costo medio"),amount(p.average_cost_minor)),field(l("Min. selling price","Prezzo minimo"),amount(p.minimum_selling_price_minor))]:[]),field(l("VAT","IVA"),percent(p.vat_rate)),field(l("Retail price","Prezzo vendita"),amount(p.price_minor),true),field(l("Sale price","Prezzo promozionale"),amount(p.sale_price_minor)),...(margin?[field(l("Markup","Ricarico"),percent(p.markup_percent)),field(l("Margin","Margine"),percent(p.profit_margin_percent))]:[])],"warehouse-record-pricing")}
    {stock&&row([field(l("On hand","Giacenza"),onHand),field(l("Incoming","In arrivo"),metrics?.incoming),field(l("Reserved","Prenotato"),reserved),field(l("Net sold (month)","Venduto netto (mese)"),metrics?.netSold),field(l("Min. stock","Scorta min."),p.low_stock_threshold),field(l("Max. stock","Scorta max."),p.max_stock_threshold),...(cost?[field(l("List cost","Listino acquisto"),amount(p.supplier_list_price_minor)),field(l("Purchase price","Prezzo acquisto"),amount(p.cost_minor)),field(l("Average cost","Costo medio"),amount(p.average_cost_minor))]:[]),...(margin?[field(l("Markup","Ricarico"),percent(p.markup_percent))]:[])],"warehouse-record-summary-quantity")}
    {stock&&snapshots.error&&<p role="alert" className="warehouse-record-warning">{translateError(snapshots.error)}</p>}
    {stock&&snapshots.loading&&<p role="status">{l("Loading movement totals…","Caricamento totali movimenti…")}</p>}
  </section>;
}
async function loadWarehouseBalances(path:string, signal:AbortSignal){
  const rows:WarehouseBalance[]=[];let page=1,last=1;
  do{const result=await api.request<Page<WarehouseBalance>>(path+"&page="+page,{signal});rows.push(...result.data);last=result.last_page;page++;if(page>101&&page<=last)throw new Error("Too many stock balances to summarize reliably.");}while(page<=last);
  return rows;
}
export function WarehouseRecordTabs({tab,onChange,stock,vista,archive,suppliers,procure}:{tab:WarehouseRecordTab;onChange:(v:WarehouseRecordTab)=>void;stock:boolean;vista:boolean;archive:boolean;suppliers:boolean;procure:boolean}){
  const {language}=useTranslation(),l=(en:string,it:string)=>language==="it"?it:en;
  const entries:[WarehouseRecordTab,string][]=[["images",l("Image","Immagine")],...(suppliers?[["supplier",l("Supplier lists","Listini fornitori")] as [WarehouseRecordTab,string]]:[]),...(stock?[["stock",l("Movement history","Storico movimenti")],["lots",l("Lots","Lotti")],["reservations",l("Reservations","Prenotazioni")],["locations",l("Locations","Ubicazioni")]] as [WarehouseRecordTab,string][]:[]),...(procure?[["orders",l("Orders","Ordini")] as [WarehouseRecordTab,string]]:[]),["summary",l("Specifications","Specifiche")],["variants",l("Variants","Varianti")],...(vista?[["vista",l("Vista publication","Pubblicazione Vista")] as [WarehouseRecordTab,string]]:[]),...(archive?[["status",l("Status","Stato")] as [WarehouseRecordTab,string]]:[])];
  return <nav className="warehouse-record-tabs" aria-label={l("Product sections","Sezioni articolo")}>
    {entries.map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>onChange(key)}>{label}</button>)}
  </nav>;
}
export function WarehouseRecordExtra({tab,product:p}:{tab:WarehouseRecordTab;product:WarehouseProduct}){
  const {language,t}=useTranslation(),{user}=useSession(),l=(en:string,it:string)=>language==="it"?it:en;
  const has=(permission:string)=>user?.permissions.includes(permission)===true;
  const [batchPage,setBatchPage]=useState(1);
  const batches=useApiResource<Page<Batch>>(tab==="lots"&&has("stock.read")?"/inventory/batches?"+new URLSearchParams({product_id:String(p.id),page:String(batchPage)}):null);
  const dash=t("common.dash"),amount=(n?:number|null)=>n==null?dash:money({...p,price_minor:n});
  if(tab==="warranty")return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Warranty","Garanzia")}</h3><p>{l("Warranty (months)","Garanzia (mesi)")}: {p.warranty_months??dash}</p></div>;
  if(tab==="supplier"&&has("suppliers.read"))return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Linked supplier","Fornitore collegato")}</h3><p>{p.supplier?.name??dash}</p>{has("financial.cost")&&<p>{l("Active supplier list cost","Costo listino fornitore attivo")}: {amount(p.supplier_list_price_minor)}</p>}<Link to="/inventory/operations?section=suppliers">{l("Open supplier lists","Apri listini fornitori")}</Link></div>;
  if(tab==="locations"&&has("stock.read"))return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Recorded location balances","Giacenze per ubicazione")}</h3><table><thead><tr>{[l("Location","Ubicazione"),l("On hand","Giacenza"),l("Reserved","Prenotato"),l("Available","Disponibile")].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{(p.balances??[]).map(b=><tr key={b.id}><td>{b.location?.name??dash}</td><td>{b.on_hand}</td><td>{b.reserved}</td><td>{b.available}</td></tr>)}</tbody></table><Link to="/inventory">{l("Warehouse balances","Giacenze di magazzino")}</Link></div>;
  if(tab==="lots"&&has("stock.read"))return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Product lots","Lotti articolo")}</h3>
    {batches.error&&<p role="alert">{batches.error}</p>}{batches.loading&&<p role="status">{l("Loading lots…","Caricamento lotti…")}</p>}
    <table><thead><tr>{[l("Lot","Lotto"),l("Location","Ubicazione"),l("Expiry","Scadenza"),l("Received","Ricevuti"),l("On hand","Giacenza")].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{batches.data?.data.map(b=><tr key={b.id}><td>{b.lot_number}</td><td>{b.location?.name??dash}</td><td>{b.expires_on??dash}</td><td>{b.received_quantity}</td><td>{b.quantity_on_hand}</td></tr>)}</tbody></table>
    {!batches.loading&&!batches.error&&batches.data?.data.length===0&&<p>{l("No lots recorded","Nessun lotto registrato")}</p>}<Paging data={batches.data} page={batchPage} onChange={setBatchPage} loading={batches.loading}/>
    <Link to="/inventory/operations?section=stock">{l("Open batch and expiry traceability","Apri tracciabilità lotti e scadenze")}</Link></div>;
  if(tab==="reservations"&&has("stock.read"))return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Reserved stock by location","Scorte prenotate per ubicazione")}</h3><table><thead><tr><th>{l("Location","Ubicazione")}</th><th>{l("Reserved","Prenotato")}</th></tr></thead><tbody>{(p.balances??[]).map(b=><tr key={b.id}><td>{b.location?.name??dash}</td><td>{b.reserved}</td></tr>)}</tbody></table><Link to={"/warehouse/movements?product_id="+p.id}>{l("Open stock movement history","Apri storico movimenti")}</Link></div>;
  if(tab==="orders"&&has("procurement.read"))return <div className="warehouse-record-extra"><h3 className="crm-home-band">{l("Purchase orders","Ordini di acquisto")}</h3><Link to="/inventory/operations?section=orders">{l("Open purchase orders","Apri ordini di acquisto")}</Link></div>;
  return null;
}
