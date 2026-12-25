
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Box, Grid2X2, List, RefreshCw, ShoppingCart, PackageCheck, History, PlugZap, LockKeyhole, ArrowLeft, WalletCards, Truck } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "../../../../contracts/session";
import { useWarehouseCopy, Command, Panel, Field, Readout, Photo, MoneyValue, Status, Table, Pager, Loading, Failure, Details } from "./InternalWarehouseParts";
import { warehouseApi, warehouseTabs, parseWarehouseTab, accessReason, safePhotoUrl, positiveQuantity, quoteAffordable, moneyCents, canReceiveOrder, type InternalWarehouseTab, type WarehouseAccess, type Envelope, type ProductListing, type SourceProduct, type Cart, type Quote, type PurchaseIntent, type CheckoutStatus, type SourceOrder, type Paginator } from "./internal-warehouse";
import { ReceivingWorkbench, ReceiptHistory } from "./InternalWarehouseReceiving";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./vista-workspace.css";
import "./internal-warehouse.css";

type Navigation = (tab: InternalWarehouseTab, orderId?: number, productId?: number) => void;
const idParam = (value: string | null): number | null => value && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : null;
function intentKey(shopId?: number|null, userId?:number|null) { return "optical:warehouse-checkout:" + (shopId ?? "none") + ":" + (userId ?? "none"); }
function readIntent(key:string):PurchaseIntent|null {
  try {const item=JSON.parse(sessionStorage.getItem(key) ?? "null"); return item && /^[a-f0-9-]{36}$/i.test(item.key) && /^[a-f0-9]{64}$/i.test(item.fingerprint) ? {key:item.key,fingerprint:item.fingerprint,canRetry:item.canRetry === true}:null;} catch{return null;}
}
function persistIntent(key:string,value:PurchaseIntent|null) {try {if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key);}catch{/* provider intent is authoritative */}}
function useVisibleRefresh(reload:()=>void, enabled:boolean, delay=12000) {
  useEffect(()=>{if(!enabled)return;const refresh=()=>{if(document.visibilityState==="visible")reload();};const timer=window.setInterval(refresh,delay);window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};},[reload,enabled,delay]);
}
function query(path:string, values:Record<string,string|number|undefined|null>) {
  const params=new URLSearchParams();for(const [key,value] of Object.entries(values))if(value!==undefined&&value!==null&&String(value)!=="")params.set(key,String(value));const search=params.toString();return warehouseApi+path+(search?"?"+search:"");
}
function formatCause(cause:unknown,fallback:string) {return cause instanceof Error?cause.message:fallback;}
function TabButton({ active, disabled, children, select }: {active:boolean;disabled?:boolean;children:ReactNode;select:()=>void}) {
  return <button type="button" aria-current={active?"page":undefined} disabled={disabled} onClick={select}>{children}</button>;
}
export default function InternalWarehousePage() {
  const {user}=useSession();const {l,t,language}=useWarehouseCopy();
  const {shop}=user??{};
  const [params,setParams]=useSearchParams();
  const tab=parseWarehouseTab(params.get("tab")), orderId=idParam(params.get("order")), productId=idParam(params.get("product"));
  const change=useCallback<Navigation>((next,order,product)=>{const q=new URLSearchParams();if(next!=="catalogue")q.set("tab",next);if(order)q.set("order",String(order));if(product)q.set("product",String(product));setParams(q);},[setParams]);
  const access=useApiResource<Envelope<WarehouseAccess>>(warehouseApi+"/access");
  useVisibleRefresh(access.reload,true,15000);
  const accessData=access.error?null:access.data?.data??null;
  const eligible=accessData?.eligible===true;
  const canPurchase=eligible&&accessData.can_purchase;
  const canReceive=eligible&&accessData.can_receive;
  const permissions=user?.permissions??[];
  const storage=intentKey(shop?.id,user?.id);
  const [pending,setPendingState]=useState<PurchaseIntent|null>(()=>readIntent(storage));
  const setPending=useCallback((value:PurchaseIntent|null)=>{persistIntent(storage,value);setPendingState(value);},[storage]);
  const [success,setSuccess]=useState<SourceOrder|null>(null);
  useEffect(()=>{
    if(!eligible||!accessData?.pending_checkout_key||!accessData.pending_quote_fingerprint)return;
    setPending({key:accessData.pending_checkout_key,fingerprint:accessData.pending_quote_fingerprint,canRetry:accessData.pending_can_retry===true});
  },[eligible,accessData?.pending_checkout_key,accessData?.pending_quote_fingerprint,accessData?.pending_can_retry,setPending]);
  const onCommitted=useCallback((order:SourceOrder)=>{setPending(null);setSuccess(order);access.reload();change("orders",order.id);},[setPending,access.reload,change]);
  const names:Record<InternalWarehouseTab,string>={catalogue:l("Browse catalogue","Sfoglia catalogo"),cart:l("Cart","Carrello"),orders:l("My Warehouse Orders","I miei ordini di magazzino"),receive:l("Receive Products","Ricevi prodotti"),history:l("Receiving history","Storico ricezioni")};
  const title=l("Internal Warehouse","Magazzino interno");
  const allowed=(view:InternalWarehouseTab)=>eligible&&(view!=="cart"||canPurchase)&&((view!=="receive"&&view!=="history")||canReceive);
  const [commands,setCommands]=useState<ReactNode>(null);
  // Workspace commands are rendered by the active workbench. No hidden actions remain from prior tabs.
  const commandKey=eligible?tab+":"+String(orderId)+":"+String(productId):"locked";
  const [actionKey,setActionKey]=useState("");
  const actionSetter=useCallback((content:ReactNode)=>{setCommands(content);setActionKey(commandKey);},[commandKey]);
  const commonActions=<>
    <button onClick={()=>access.reload()} disabled={access.loading}><RefreshCw aria-hidden="true"/>{l("Refresh access","Aggiorna accesso")}</button>
    {permissions.includes("stock.read")&&<Link to="/inventory"><Box aria-hidden="true"/>{l("Local Warehouse","Magazzino locale")}</Link>}
    {permissions.includes("integrations.read")&&<Link to="/integrations/vista"><PlugZap aria-hidden="true"/>{l("Vista connection","Connessione Vista")}</Link>}
  </>;
  const renew=safePhotoUrl(accessData?.renewal_url||user?.vista_subscription?.renewal_url);
  const nav=(horizontal:boolean)=><nav className={horizontal?"crm-iw-tabs":"crm-home-side-links crm-iw-nav"} aria-label={horizontal?l("Internal Warehouse tabs","Schede magazzino interno"):l("Internal Warehouse workspace","Area magazzino interno")}>
    {warehouseTabs.map(view=><TabButton key={view} active={tab===view} disabled={!allowed(view)} select={()=>{setSuccess(null);change(view);}}>{names[view]}{view==="cart"&&pending?" •":""}</TabButton>)}
    {!horizontal&&permissions.includes("stock.read")&&<Link to="/inventory">{l("My local Warehouse","Il mio magazzino locale")}</Link>}
    {!horizontal&&permissions.includes("integrations.read")&&<Link to="/integrations/vista">{l("Vista connection","Connessione Vista")}</Link>}
  </nav>;
  return <div className="crm-home crm-iw-workspace">
    {nav(true)}
    <div className="crm-home-workbench">
      <aside className="crm-home-side"><h2 className="crm-home-band">{title}</h2>{nav(false)}
        <section className="crm-home-side-box"><h2 className="crm-home-band">{l("Workspace","Area di lavoro")}</h2><p>{shop?.name??"—"}</p><p>{l("Vista Express central supply","Fornitura centrale Vista Express")}</p></section>
      </aside>
      <section className="crm-home-center">
        <h1 className="crm-home-band">{title} / {names[tab]}</h1>
        <div className="crm-home-content crm-iw-content" aria-busy={access.loading&&!access.data}>
          {access.loading&&!access.data?<Loading label={l("Verifying subscription and seller access","Verifica abbonamento e accesso venditore")}/>:!eligible?
            <>
              <Panel title={l("Internal Warehouse access","Accesso al magazzino interno")}><div className="crm-iw-note"><LockKeyhole className="inline size-4" aria-hidden="true"/> <strong>{l("Access restricted","Accesso limitato")}</strong></div>
                {access.error?<Failure message={access.error} retry={access.reload}/>:<p role="status">{accessReason(accessData?.reason,language==="it")}</p>}
                <p>{l("This module uses an eligible active Vista Express subscription and authorized shop operator. Your local warehouse records remain unchanged.","Questo modulo richiede un abbonamento Vista Express attivo e un operatore autorizzato. Le scorte del magazzino locale restano invariate.")}</p>
                <div className="crm-vista-buttons">{renew&&<a href={renew} className="crm-vista-button primary" target="_blank" rel="noopener noreferrer">{l("View subscription plans","Visualizza piani di abbonamento")}</a>}
                  {permissions.includes("integrations.read")&&<Link className="crm-vista-button" to="/integrations/vista">{l("Vista connection","Connessione Vista")}</Link>}<Command onClick={access.reload} disabled={access.loading}>{l("Refresh access","Aggiorna accesso")}</Command>
                </div>
              </Panel>
            </>:!allowed(tab)?
              <Panel title={l("Permission required","Permesso richiesto")}><p role="alert">{l("You are not authorized for this action. Contact your shop administrator.","Non sei autorizzato a questa operazione. Contatta l'amministratore del negozio.")}</p><Command onClick={()=>change("catalogue")}>{names.catalogue}</Command></Panel>:
              <>
                {success&&tab==="orders"&&orderId===success.id&&<Panel title={l("Order confirmation","Conferma ordine")}><strong role="status">{l("Payment confirmed","Pagamento confermato")} · {success.order_number}</strong><p>{l("Local stock remains unchanged until receipt.","Il magazzino locale non cambia fino alla ricezione.")}</p></Panel>}
                {pending&&tab!=="cart"&&canPurchase&&<div className="crm-iw-note" role="status">{l("An unfinished checkout needs reconciliation.","Un acquisto non concluso richiede verifica.")} <Command onClick={()=>change("cart")}>{l("Check purchase","Verifica acquisto")}</Command></div>}
                {tab==="catalogue"&&(productId?<ProductDetail key={productId} id={productId} canPurchase={canPurchase} pending={!!pending} navigate={change} setActions={actionSetter}/>:<Catalogue canPurchase={canPurchase} navigate={change} setActions={actionSetter}/>)}
                {tab==="cart"&&<CartWorkbench pending={pending} setPending={setPending} onCommitted={onCommitted} navigate={change} setActions={actionSetter} refreshAccess={access.reload} walletUrl={safePhotoUrl(accessData?.wallet_url)}/>}
                {tab==="orders"&&(orderId?<OrderDetail key={orderId} id={orderId} canReceive={canReceive} navigate={change} setActions={actionSetter}/>:<OrderRegister navigate={change} canReceive={canReceive} receivingOnly={false} setActions={actionSetter}/>)}
                {tab==="receive"&&(orderId?<ReceivingWorkbench key={orderId} orderId={orderId} navigate={change} setActions={actionSetter}/>:<OrderRegister navigate={change} canReceive={canReceive} receivingOnly setActions={actionSetter}/>)}
                {tab==="history"&&<ReceiptHistory navigate={change} setActions={actionSetter}/>}
              </>}
        </div>
      </section>
      <aside className="crm-home-actions crm-iw-actions" aria-label={t("common.actions")}><h2 className="crm-home-band">{t("common.actions")}</h2>{eligible&&actionKey===commandKey&&commands}{commonActions}</aside>
    </div>
  </div>;
}
type ChildProps={navigate:Navigation;setActions:(content:ReactNode)=>void};


function Catalogue({canPurchase,navigate,setActions}:ChildProps&{canPurchase:boolean}) {
  const {l,t}=useWarehouseCopy();const [search,setSearch]=useState(""),[category,setCategory]=useState(""),[availability,setAvailability]=useState("in_stock"),[page,setPage]=useState(1),[grid,setGrid]=useState(false);
  const list=useApiResource<Envelope<ProductListing>>(query("/products",{search:search.trim(),category_id:category,availability,page,per_page:24}));
  useVisibleRefresh(list.reload,true);
  const data=list.error?undefined:list.data?.data;
  const rows=data?.products.data??[];
  useEffect(()=>{setActions(<><button onClick={()=>setGrid(false)} aria-pressed={!grid}><List aria-hidden="true"/>{l("List view","Vista elenco")}</button><button onClick={()=>setGrid(true)} aria-pressed={grid}><Grid2X2 aria-hidden="true"/>{l("Grid view","Vista griglia")}</button>{canPurchase&&<button onClick={()=>navigate("cart")}><ShoppingCart aria-hidden="true"/>{l("Open cart","Apri carrello")} ({data?.cart_count??"—"})</button>}<button onClick={()=>navigate("orders")}><Truck aria-hidden="true"/>{l("My orders","I miei ordini")}</button><button onClick={list.reload} disabled={list.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button></>)},[setActions,grid,canPurchase,navigate,data?.cart_count,list.reload,list.loading,l,t]);
  return <>
    <div className="crm-iw-note">{l("Central wholesale inventory","Disponibilità centrale all'ingrosso")} · {list.loading?l("Checking availability","Verifica disponibilità"):list.error?l("Source unavailable","Origine non disponibile"):l("Availability checked from Vista Express","Disponibilità verificata da Vista Express")}</div>
    <div className="crm-iw-fields filters">
      <Field label={l("Search name or SKU","Cerca nome o SKU")}><input type="search" maxLength={100} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} /></Field>
      <Field label={l("Category","Categoria")}><select value={category} onChange={e=>{setCategory(e.target.value);setPage(1)}}><option value="">{l("All categories","Tutte le categorie")}</option>{data?.categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Field label={l("Availability","Disponibilità")}><select value={availability} onChange={e=>{setAvailability(e.target.value);setPage(1)}}><option value="in_stock">{l("In stock","Disponibile")}</option><option value="out_of_stock">{l("Out of stock","Esaurito")}</option><option value="all">{t("common.all")}</option></select></Field>
    </div>
    <div className="crm-vista-buttons"><Command onClick={()=>setGrid(false)} primary={!grid}>{l("List view","Vista elenco")}</Command><Command onClick={()=>setGrid(true)} primary={grid}>{l("Grid view","Vista griglia")}</Command>{canPurchase&&<Command onClick={()=>navigate("cart")}>{l("Open cart","Apri carrello")} ({data?.cart_count??"—"})</Command>}</div>
    <Panel title={l("Available products","Prodotti disponibili")}>
      {list.error?<Failure message={list.error} retry={list.reload}/>:list.loading&&!data?<Loading/>:!rows.length?<p className="crm-iw-empty">{l("No products found","Nessun prodotto trovato")}</p>:grid?<div className="crm-iw-grid">{rows.map(product=><article key={product.id}>
        <Photo url={product.image_url} name={product.name}/><strong>{product.name}</strong><small>{product.sku??"—"}</small>
        <span>{product.category?.name??"—"}</span><span>{l("Wholesale","Ingrosso")}: <strong><MoneyValue value={product.price}/></strong></span><span><Status status={product.stock_quantity>0?"in_stock":"out_of_stock"}/> {product.stock_quantity}</span>
        <Command onClick={()=>navigate("catalogue",undefined,product.id)}>{l("Details","Dettagli")}</Command>
      </article>)}</div>:<Table label={l("Available products","Prodotti disponibili")} headers={[l("Product / SKU","Prodotto / SKU"),l("Category","Categoria"),l("Colour / size","Colore / calibro"),l("Available","Disponibile"),l("Wholesale","Ingrosso"),t("common.actions")]}>
        {rows.map(product=><tr key={product.id}><td className="crm-iw-item"><strong>{product.name}</strong><small>{product.sku??"—"}</small></td><td>{product.category?.name??"—"}</td><td>{[product.color,product.lens_size,product.bridge_size].filter(Boolean).join(" / ")||"—"}</td><td><Status status={product.stock_quantity>0?"in_stock":"out_of_stock"}/> {product.stock_quantity}</td><td><MoneyValue value={product.price}/></td><td><Command onClick={()=>navigate("catalogue",undefined,product.id)}>{l("Details","Dettagli")}</Command></td></tr>)}
      </Table>}
      <Pager page={page} setPage={setPage} data={data?.products} loading={list.loading}/>
    </Panel>
    <p className="crm-iw-note">{l("Prices, item status and availability come from Vista Express. Browsing does not create local products or change your stock.","Prezzi, stato e disponibilità provengono da Vista Express. La consultazione non crea prodotti locali e non modifica le scorte.")}</p>
  </>;
}
function ProductDetail({id,canPurchase,pending,navigate,setActions}:ChildProps&{id:number;canPurchase:boolean;pending:boolean}) {
  const {l,t}=useWarehouseCopy();const detail=useApiResource<Envelope<SourceProduct>>(warehouseApi+"/products/"+id);
  useVisibleRefresh(detail.reload,true);
  const product=detail.error?undefined:detail.data?.data;
  const [qty,setQty]=useState("1"),[feedback,setFeedback]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const lock=useRef(false);
  const quantity=product&&positiveQuantity(qty,product.stock_quantity);
  const enabled=!!product&&canPurchase&&!pending&&!busy&&!detail.loading&&!!quantity&&product.stock_quantity>0&&product.purchasable!==false;
  const add=useCallback(async(go:boolean)=>{
    if(!enabled||!quantity||lock.current)return;lock.current=true;setBusy(true);setFeedback("");setError("");
    try {await api.post(warehouseApi+"/cart/items",{warehouse_product_id:id,quantity});setFeedback(l("Product added to the warehouse cart","Prodotto aggiunto al carrello di magazzino"));detail.reload();if(go)navigate("cart");}
    catch(cause){setError(formatCause(cause,t("common.requestFailed")));detail.reload();}
    finally{lock.current=false;setBusy(false);}
  },[enabled,quantity,id,l,t,detail.reload,navigate]);
  useEffect(()=>{setActions(<><button disabled={!enabled} onClick={()=>void add(false)}><ShoppingCart aria-hidden="true"/>{l("Add to cart","Aggiungi al carrello")}</button><button disabled={!enabled} onClick={()=>void add(true)}><WalletCards aria-hidden="true"/>{l("Buy now","Acquista ora")}</button>{canPurchase&&<button onClick={()=>navigate("cart")}><ShoppingCart aria-hidden="true"/>{l("Open cart","Apri carrello")}</button>}<button onClick={()=>navigate("catalogue")}><ArrowLeft aria-hidden="true"/>{l("Back to list","Torna all'elenco")}</button><button onClick={detail.reload} disabled={detail.loading||busy}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button></>)},[setActions,enabled,add,navigate,canPurchase,l,t,detail.reload,detail.loading,busy]);
  if(detail.error)return <Failure message={detail.error} retry={detail.reload}/>;
  if(!product)return <Loading/>;
  const attrs:Array<[ReactNode,ReactNode]>=[
    [l("Colour","Colore"),product.color], [l("Lens size","Calibro"),product.lens_size], [l("Bridge","Ponte"),product.bridge_size], [l("Temple length","Lunghezza asta"),product.temple_size],
  ];const technical:Record<string,[string,string]>={brand:["Brand","Marca"],material:["Material","Materiale"],replacement_frequency:["Replacement","Ricambio"],pack_size:["Pack size","Formato confezione"],base_curve:["Base curve","Curva base"],diameter:["Diameter","Diametro"],water_content:["Water content","Contenuto d'acqua"],volume:["Volume","Volume"],volume_ml:["Volume (ml)","Volume (ml)"],expiry:["Expiry","Scadenza"],expiry_date:["Expiry date","Data scadenza"],solution_type:["Solution type","Tipo soluzione"],pack_type:["Pack type","Tipo confezione"]};
  return <>
    {error&&<Failure message={error}/>} {feedback&&<p role="status" className="crm-iw-note">{feedback}</p>}
    <Panel title={l("Product details","Dettagli prodotto")}><div className="crm-iw-detail-layout">
      <section><Photo url={product.image_url} name={product.name}/><p>{l("Source product image","Immagine prodotto di origine")}</p></section>
      <section className="crm-iw-content">
        <h2>{product.name}</h2><p>{l("SKU","SKU")}: {product.sku??"—"} · {product.category?.name??"—"}</p>
        <span><Status status={product.stock_quantity>0?"in_stock":"out_of_stock"}/> {product.stock_quantity} {l("available","disponibili")}</span>
        <span className="price"><MoneyValue value={product.price}/> / {l("unit","unità")}</span>
        <span>{l("Shipping per distinct line","Spedizione per riga distinta")}: <MoneyValue value={product.shipping_fee}/></span>
        <div className="crm-iw-fields"><Field label={l("Quantity","Quantità")}><input type="number" min={1} max={product.stock_quantity} value={qty} disabled={!canPurchase||busy||!!pending||product.stock_quantity<1} onChange={e=>setQty(e.target.value)} /></Field></div>
        <div className="crm-vista-buttons">{canPurchase&&<><Command primary onClick={()=>void add(false)} disabled={!enabled}>{l("Add to cart","Aggiungi al carrello")}</Command><Command onClick={()=>void add(true)} disabled={!enabled}>{l("Buy now","Acquista ora")}</Command></>}<Command onClick={()=>navigate("catalogue")}>{l("Back to list","Torna all'elenco")}</Command></div>
      </section>
    </div></Panel>
    <Panel title={l("Product attributes","Attributi prodotto")}><Details values={[...attrs,...Object.entries(product.details??{}).filter(([,v])=>typeof v==="string"||typeof v==="number"||typeof v==="boolean").map(([key,value]):[ReactNode,ReactNode]=>[technical[key]?l(...technical[key]):key,String(value)])]}/></Panel>
    <Panel title={t("common.description")}><p>{product.description||l("Not supplied","Non fornita")}</p><p>{l("Choose the exact listed SKU and available quantity. The Vista warehouse does not provide a separate variant matrix.","Scegli lo SKU esatto e la quantità disponibile. Il magazzino Vista non fornisce una matrice varianti separata.")}</p></Panel>
  </>;
}


function CartAmounts({value}: {value:Cart}) {const {l}=useWarehouseCopy();return <div className="crm-iw-summary"><dl>
  <div><dt>{l("Products","Prodotti")}</dt><dd><MoneyValue value={value.subtotal} currency={value.currency}/></dd></div>
  <div><dt>{l("Shipping (per distinct line)","Spedizione (per riga distinta)")}</dt><dd><MoneyValue value={value.shipping_fee} currency={value.currency}/></dd></div>
  <div><dt>{l("Total","Totale")}</dt><dd><MoneyValue value={value.total} currency={value.currency}/></dd></div>
</dl></div>;}
function CartLineRow({line,disabled,change,remove}:{line:Cart["items"][number];disabled:boolean;change:(quantity:number)=>void;remove:()=>void}) {
  const {l}=useWarehouseCopy();const product=line.product;const [qty,setQty]=useState(String(line.quantity));
  useEffect(()=>setQty(String(line.quantity)),[line.quantity]);
  const valid=product&&positiveQuantity(qty,product.stock_quantity),purchasable=!!product&&product.purchasable!==false&&line.purchasable!==false&&product.stock_quantity>0;
  return <tr><td className="crm-iw-item"><strong>{product?.name??l("Unavailable item","Articolo non disponibile")}</strong><small>{product?.sku??"—"}</small>{!purchasable&&<Status status="unavailable"/>}</td>
    <td><input aria-label={l("Quantity","Quantità")+" "+(product?.sku??line.id)} type="number" min={1} max={product?.stock_quantity??0} value={qty} disabled={disabled||!purchasable} onChange={e=>setQty(e.target.value)} style={{width:64,border:"1px solid var(--crm-line)",padding:3}}/></td>
    <td><MoneyValue value={product?.price}/></td><td><MoneyValue value={product?.shipping_fee}/></td><td>{purchasable?product?.stock_quantity:"—"}</td>
    <td><div className="crm-vista-buttons"><Command disabled={disabled||!purchasable||!valid||valid===line.quantity} onClick={()=>{if(valid)change(valid)}}>{l("Update","Aggiorna")}</Command><Command disabled={disabled} onClick={remove}>{l("Remove","Rimuovi")}</Command></div></td>
  </tr>;
}
function CartWorkbench({pending,setPending,onCommitted,navigate,setActions,refreshAccess,walletUrl}:ChildProps&{
  pending:PurchaseIntent|null;setPending:(intent:PurchaseIntent|null)=>void;onCommitted:(order:SourceOrder)=>void;refreshAccess:()=>void;walletUrl?:string;
}) {
  const {l,t}=useWarehouseCopy();const cart=useApiResource<Envelope<Cart>>(warehouseApi+"/cart");
  const [quote,setQuote]=useState<Quote|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const lock=useRef(false);const value=cart.error?undefined:cart.data?.data;
  useVisibleRefresh(cart.reload,!busy&&!quote);
  const mutation=async(path:string,method:string,body?:object)=>{
    if(lock.current||pending)return;lock.current=true;setBusy(true);setError("");setNotice("");setQuote(null);
    try {await api.request(warehouseApi+path,{method,...(body?{body:JSON.stringify(body)}:{})});cart.reload();}
    catch(cause){setError(formatCause(cause,t("common.requestFailed")));cart.reload();}
    finally{lock.current=false;setBusy(false);}
  };
  const canReview=!pending&&!busy&&!cart.loading&&!!value?.items.length&&value?.can_checkout!==false&&value?.items.every(line=>line.purchasable!==false&&line.product?.purchasable!==false);
  const review=useCallback(async()=>{
    if(!canReview||lock.current)return;lock.current=true;setBusy(true);setError("");setNotice("");
    try {const result=await api.request<Envelope<Quote>>(warehouseApi+"/quote");setQuote(result.data);}
    catch(cause){setError(formatCause(cause,t("common.requestFailed")));cart.reload();}
    finally{lock.current=false;setBusy(false);}
  },[canReview,t,cart.reload]);
  const processStatus=useCallback((result:CheckoutStatus,intent:PurchaseIntent)=>{
    if(result.state==="committed"&&result.order){setQuote(null);setNotice("");onCommitted(result.order);return;}
    if(result.state==="failed"){setPending(null);setQuote(null);refreshAccess();cart.reload();setNotice(l("Purchase was not completed. Review an updated cart and quote before paying again.","Acquisto non completato. Verifica il carrello e un preventivo aggiornato prima di pagare di nuovo."));return;}
    // A local/provider intent has not reached a confirmed outcome. Retain the
    // original key and quote until the same operation is resolved; no new order.
    setPending({key:intent.key,fingerprint:result.quote_fingerprint||intent.fingerprint,canRetry:result.state==="not_found"||result.can_retry===true});
    setNotice(l("No confirmed purchase outcome yet. Check again or retry exactly this purchase when permitted.","Esito dell'acquisto non ancora confermato. Verifica ancora o riprova lo stesso acquisto quando consentito."));
    refreshAccess();
  },[setPending,onCommitted,refreshAccess,cart.reload,l]);
  const status=useCallback(async()=>{
    if(!pending||lock.current)return;lock.current=true;setBusy(true);setError("");
    try {const result=await api.request<Envelope<CheckoutStatus>>(warehouseApi+"/checkout/"+encodeURIComponent(pending.key));processStatus(result.data,pending);}
    catch(cause){setError(formatCause(cause,t("common.requestFailed")));}
    finally{lock.current=false;setBusy(false);}
  },[pending,processStatus,t]);
  async function submit(intent?:PurchaseIntent) {
    if(lock.current||(!intent&&(!quote||pending||!quoteAffordable(quote)))||(intent&&!intent.canRetry))return;
    const original=intent??{key:crypto.randomUUID(),fingerprint:quote!.quote_fingerprint,canRetry:true};
    lock.current=true;setBusy(true);setError("");setNotice("");setPending(original);setQuote(null);
    try{const result=await api.post<Envelope<SourceOrder>>(warehouseApi+"/checkout",{idempotency_key:original.key,quote_fingerprint:original.fingerprint});onCommitted(result.data);}
    catch(cause){
      setError(formatCause(cause,t("common.requestFailed")));setNotice(l("Purchase response could not be confirmed. Do not submit a new payment. Verify this purchase first.","Risposta dell'acquisto non confermata. Non inviare un nuovo pagamento. Verifica prima questo acquisto."));
      try{const result=await api.request<Envelope<CheckoutStatus>>(warehouseApi+"/checkout/"+encodeURIComponent(original.key));processStatus(result.data,original);}catch{/* retain original intent for manual reconciliation */}
      if(cause instanceof ApiError && cause.code==="warehouse_quote_changed")cart.reload();
    }
    finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{setActions(<><button onClick={()=>void review()} disabled={!canReview}><WalletCards aria-hidden="true"/>{l("Review checkout","Rivedi acquisto")}</button>{pending&&<button onClick={()=>void status()} disabled={busy}><RefreshCw aria-hidden="true"/>{l("Check purchase","Verifica acquisto")}</button>}<button onClick={()=>navigate("catalogue")}><ArrowLeft aria-hidden="true"/>{l("Continue browsing","Continua a sfogliare")}</button><button onClick={cart.reload} disabled={busy||cart.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button></>)},[setActions,review,canReview,pending,status,busy,navigate,cart.reload,cart.loading,l,t]);
  const available=quote&&moneyCents(quote.wallet_available),total=quote&&moneyCents(quote.total);
  return <>
    {error&&<Failure message={error}/>} {notice&&<p className="crm-iw-note" role="status">{notice}</p>}
    {pending&&<Panel title={l("Purchase awaiting reconciliation","Acquisto da verificare")}><p>{l("A purchase may already have been processed. No new payment can be submitted until the original request is resolved.","Un acquisto potrebbe essere già stato elaborato. Nessun altro pagamento è consentito fino alla risoluzione della richiesta originale.")}</p><p>{l("Reference","Riferimento")}: {pending.key}</p><div className="crm-vista-buttons"><Command primary disabled={busy} onClick={()=>void status()}>{l("Check purchase","Verifica acquisto")}</Command>{pending.canRetry&&<Command disabled={busy} onClick={()=>void submit(pending)}>{l("Retry this same purchase","Riprova lo stesso acquisto")}</Command>}</div></Panel>}
    <div className="crm-iw-note">{l("The warehouse cart is shared with your Vista Seller Panel. Items are not reserved until checkout.","Il carrello del magazzino è condiviso con il pannello venditore Vista. Gli articoli non vengono riservati fino all'acquisto.")}</div>
    <Panel title={l("Warehouse cart","Carrello del magazzino")}>
      {cart.error?<Failure message={cart.error} retry={cart.reload}/>:!value?<Loading/>:!value.items.length?<p>{l("Your warehouse cart is empty","Il carrello del magazzino è vuoto")}</p>:<Table label={l("Cart items","Articoli nel carrello")} headers={[l("SKU / product","SKU / prodotto"),l("Qty","Qtà"),l("Unit price","Prezzo unitario"),l("Shipping","Spedizione"),l("Available","Disponibili"),t("common.actions")]}>
        {value.items.map(line=><CartLineRow key={line.id} line={line} disabled={busy||!!pending||cart.loading} change={quantity=>void mutation("/cart/items/"+line.id,"PUT",{quantity})} remove={()=>void mutation("/cart/items/"+line.id,"DELETE")}/>)}
      </Table>}
    </Panel>
    {value&&<div className="crm-iw-split"><Panel title={l("Availability and notices","Disponibilità e avvisi")}><p>{l("Vista revalidates the order totals, stock and delivery address before debiting the wallet. Changed prices require a new review.","Vista riconvalida importi, disponibilità e indirizzo prima dell'addebito. Prezzi modificati richiedono una nuova verifica.")}</p><Command onClick={()=>navigate("catalogue")}>{l("Continue browsing","Continua a sfogliare")}</Command></Panel><Panel title={l("Order summary","Riepilogo ordine")}><CartAmounts value={value}/><Command primary disabled={!canReview} onClick={()=>void review()}>{l("Review checkout","Rivedi acquisto")}</Command></Panel></div>}
    {quote&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setQuote(null)}}><DialogContent className="crm-iw-dialog" onEscapeKeyDown={event=>{if(busy)event.preventDefault()}} onInteractOutside={event=>{if(busy)event.preventDefault()}}>
      <DialogHeader><DialogTitle>{l("Confirm Warehouse purchase","Conferma acquisto magazzino")}</DialogTitle><DialogDescription>{l("Confirm the current verified order, delivery address and exact Seller Wallet charge.","Conferma ordine, indirizzo di consegna e addebito esatto del wallet venditore verificati.")}</DialogDescription></DialogHeader>
      <DialogBody><div className="crm-iw-content">
        <Readout label={l("Verified delivery address","Indirizzo di consegna verificato")}>{quote.shipping_address? [quote.shipping_address.store_name,quote.shipping_address.business_address].filter(Boolean).join(" · "):l("Unavailable","Non disponibile")}</Readout>
        <Table label={l("Verified purchase lines","Righe di acquisto verificate")} headers={[l("Item","Articolo"),l("Qty","Qtà"),l("Price","Prezzo"),l("Shipping","Spedizione")]}>{quote.items.map(line=><tr key={line.id}><td>{line.product?.name??"—"} · {line.product?.sku??"—"}</td><td>{line.quantity}</td><td><MoneyValue value={line.product?.price}/></td><td><MoneyValue value={line.product?.shipping_fee}/></td></tr>)}</Table>
        <CartAmounts value={quote}/><div className="crm-iw-kpis"><Readout label={l("Wallet available","Wallet disponibile")}><MoneyValue value={quote.wallet_available} currency={quote.currency}/></Readout><Readout label={l("Total charged","Totale addebitato")}><MoneyValue value={quote.total} currency={quote.currency}/></Readout><Readout label={l("Remaining after payment","Disponibilità dopo pagamento")}>{typeof available==="number"&&typeof total==="number"&&available>=total?<MoneyValue value={((available-total)/100).toFixed(2)} currency={quote.currency}/>:"—"}</Readout></div>
        {!quoteAffordable(quote)&&<p className="crm-vista-alert" role="alert">{typeof available==="number"&&typeof total==="number"&&available<total?l("Insufficient Seller Wallet balance. Review or top up via the existing Vista Seller Panel.","Saldo wallet venditore insufficiente. Verifica o ricarica nel pannello venditore Vista."):l("The current quote or verified delivery address is incomplete. Resolve this in Vista Express before purchasing.","Il preventivo o l'indirizzo verificato è incompleto. Risolvi in Vista Express prima dell'acquisto.")}</p>}
        {walletUrl&&<a className="crm-vista-button" href={walletUrl} target="_blank" rel="noopener noreferrer">{l("Open Seller Wallet","Apri wallet venditore")}</a>}<p className="crm-iw-note">{l("Central stock is deducted on successful payment. Local stock does not change until physical receiving is confirmed.","Le scorte centrali vengono detratte al pagamento riuscito. Le scorte locali cambiano solo alla conferma della ricezione fisica.")}</p>
      </div></DialogBody>
      <DialogFooter><Command onClick={()=>setQuote(null)} disabled={busy}>{t("common.cancel")}</Command><Command primary disabled={busy||!quoteAffordable(quote)||!!pending} onClick={()=>void submit()}>{l("Pay","Paga")} <MoneyValue value={quote.total} currency={quote.currency}/></Command></DialogFooter>
    </DialogContent></Dialog>}
  </>;
}


function OrderRegister({navigate,setActions,canReceive,receivingOnly}:ChildProps&{canReceive:boolean;receivingOnly:boolean}) {
  const {l,t,formatDateTime}=useWarehouseCopy();
  const [search,setSearch]=useState(""),[status,setStatus]=useState(""),[payment,setPayment]=useState(""),[page,setPage]=useState(1);
  const orders=useApiResource<Envelope<Paginator<SourceOrder>>>(query("/orders",{search:search.trim(),status:receivingOnly?"delivered":status,payment_status:receivingOnly?"paid":payment,page,per_page:25}));
  useVisibleRefresh(orders.reload,true);
  const data=orders.error?undefined:orders.data?.data;
  useEffect(()=>{setActions(<><button onClick={orders.reload} disabled={orders.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button><button onClick={()=>navigate("catalogue")}><Box aria-hidden="true"/>{l("Browse catalogue","Sfoglia catalogo")}</button>{!receivingOnly&&canReceive&&<button onClick={()=>navigate("receive")}><PackageCheck aria-hidden="true"/>{l("Receive products","Ricevi prodotti")}</button>}{canReceive&&<button onClick={()=>navigate("history")}><History aria-hidden="true"/>{l("Receiving history","Storico ricezioni")}</button>}</>)},[setActions,orders.reload,orders.loading,navigate,receivingOnly,canReceive,l,t]);
  return <>
    {receivingOnly&&<p className="crm-iw-note">{l("Only paid and delivered orders can be received. Choose an order and confirm physical receipt; local stock is not posted automatically.","Si possono ricevere solo ordini pagati e consegnati. Seleziona un ordine e conferma la ricezione fisica; le scorte non vengono caricate automaticamente.")}</p>}
    <div className="crm-iw-fields filters"><Field label={l("Search order reference","Cerca riferimento ordine")}><input value={search} type="search" onChange={e=>{setSearch(e.target.value);setPage(1)}} maxLength={100}/></Field>
      {!receivingOnly&&<><Field label={l("Fulfilment status","Stato evasione")}><select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">{t("common.all")}</option>{[["pending",l("Pending","In attesa")],["confirmed",l("Confirmed","Confermato")],["processing",l("Processing","In lavorazione")],["shipped",l("Shipped","Spedito")],["delivered",l("Delivered","Consegnato")],["cancelled",l("Cancelled","Annullato")]].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label={l("Payment status","Stato pagamento")}><select value={payment} onChange={e=>{setPayment(e.target.value);setPage(1)}}><option value="">{t("common.all")}</option><option value="paid">{l("Paid","Pagato")}</option><option value="refunded">{l("Refunded","Rimborsato")}</option></select></Field></>}
    </div>
    <Panel title={receivingOnly?l("Delivered orders","Ordini consegnati"):l("My Warehouse Orders","I miei ordini di magazzino")}>
    {orders.error?<Failure message={orders.error} retry={orders.reload}/>:!data?<Loading/>:!data.data.length?<p>{l("No orders found","Nessun ordine trovato")}</p>:<Table label={l("Warehouse orders","Ordini di magazzino")} headers={[l("Order number","Numero ordine"),t("common.date"),l("Payment","Pagamento"),l("Fulfilment","Evasione"),l("Units","Unità"),l("Received","Ricevuti"),l("Outstanding","Residui"),t("common.total"),t("common.actions")]}>
      {data.data.map(order=><tr key={order.id}><td className="crm-iw-item"><strong>{order.order_number}</strong></td><td>{order.created_at?formatDateTime(order.created_at):"—"}</td><td><Status status={order.payment_status}/></td><td><Status status={order.status}/></td>
        <td>{order.items?.reduce((sum,line)=>sum+line.quantity,0)??(typeof order.received_quantity==="number"&&typeof order.outstanding_quantity==="number"?order.received_quantity+order.outstanding_quantity:"—")}</td><td>{order.received_quantity??"—"}</td><td>{order.outstanding_quantity??"—"}</td><td><MoneyValue value={order.total} currency={order.currency}/></td><td><div className="crm-vista-buttons"><Command onClick={()=>navigate("orders",order.id)}>{l("Details","Dettagli")}</Command>{canReceive&&canReceiveOrder(order)&&order.outstanding_quantity!==0&&<Command onClick={()=>navigate("receive",order.id)} primary>{l("Receive products","Ricevi prodotti")}</Command>}</div></td>
      </tr>)}</Table>}
      <Pager page={page} setPage={setPage} data={data} loading={orders.loading}/>
    </Panel>
    <p className="crm-iw-note">{l("Fulfilment status is supplied by Vista. Delivered does not mean stock has been physically posted into the local warehouse.","Lo stato di evasione proviene da Vista. Consegnato non significa che le scorte siano già state caricate fisicamente nel magazzino locale.")}</p>
  </>;
}
function OrderDetail({id,navigate,setActions,canReceive}:ChildProps&{id:number;canReceive:boolean}) {
  const {l,t,formatDateTime}=useWarehouseCopy();const detail=useApiResource<Envelope<SourceOrder>>(warehouseApi+"/orders/"+id);
  useVisibleRefresh(detail.reload,true);
  const order=detail.error?undefined:detail.data?.data;
  const qty=order?.items?.reduce((sum,line)=>sum+line.quantity,0);
  const eligible=canReceive&&!!order&&canReceiveOrder(order)&&order.outstanding_quantity!==0&&!detail.loading;
  useEffect(()=>{setActions(<>{canReceive&&<button onClick={()=>navigate("receive",id)} disabled={!eligible}><PackageCheck aria-hidden="true"/>{l("Receive products","Ricevi prodotti")}</button>}{canReceive&&<button onClick={()=>navigate("history")}><History aria-hidden="true"/>{l("Receiving history","Storico ricezioni")}</button>}<button onClick={detail.reload} disabled={detail.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button><button onClick={()=>navigate("orders")}><ArrowLeft aria-hidden="true"/>{l("Back to orders","Torna agli ordini")}</button></>)},[setActions,canReceive,navigate,id,eligible,detail.reload,detail.loading,l,t]);
  if(detail.error)return <Failure message={detail.error} retry={detail.reload}/>;
  if(!order)return <Loading/>;
  const when=(value?:string|null)=>value?formatDateTime(value):"—";
  return <>
    <Panel title={order.order_number}><div className="crm-iw-kpis"><Readout label={l("Payment","Pagamento")}><Status status={order.payment_status}/></Readout><Readout label={l("Fulfilment","Evasione")}><Status status={order.status}/></Readout><Readout label={l("Local receiving","Ricezione locale")}>{order.received_quantity??"—"} / {qty??"—"}</Readout><Readout label={l("Outstanding","Residui")}>{order.outstanding_quantity??"—"}</Readout></div>
      <div className="crm-vista-buttons">{canReceive&&<Command primary disabled={!eligible} onClick={()=>navigate("receive",id)}>{l("Receive products","Ricevi prodotti")}</Command>}{canReceive&&<Command onClick={()=>navigate("history")}>{l("Receiving history","Storico ricezioni")}</Command>}<Command onClick={()=>navigate("orders")}>{l("Back to orders","Torna agli ordini")}</Command></div>
    </Panel>
    <Panel title={l("Order lines","Righe ordine")}><Table label={l("Order lines","Righe ordine")} headers={[l("SKU / product","SKU / prodotto"),l("Ordered","Ordinati"),l("Unit price","Prezzo unitario"),l("Line total","Totale riga")]}>{(order.items??[]).map(line=><tr key={line.id}><td className="crm-iw-item"><strong>{line.product_name}</strong><small>{line.sku}</small></td><td>{line.quantity}</td><td><MoneyValue value={line.unit_price} currency={order.currency}/></td><td><MoneyValue value={line.line_total} currency={order.currency}/></td></tr>)}</Table><CartAmounts value={{cart:{id:0},items:[],subtotal:order.subtotal,shipping_fee:order.shipping_fee,total:order.total,currency:order.currency??"EUR"}}/></Panel>
    <Panel title={l("Delivery and payment facts","Dati di consegna e pagamento")}><Details values={[[l("Order date","Data ordine"),when(order.created_at)],[l("Paid at","Pagato il"),when(order.paid_at)],[l("Delivered at","Consegnato il"),when(order.delivered_at)],[l("Cancelled at","Annullato il"),when(order.cancelled_at)],[l("Carrier","Corriere"),order.shipping_carrier],[l("Tracking number","Numero di tracciamento"),order.tracking_number],[l("Verified delivery address","Indirizzo di consegna verificato"),order.shipping_address?.business_address],[l("Shipping notes","Note di spedizione"),order.shipping_notes]]}/><p>{l("Source order and payment figures are read-only. Changes to local receipt quantities are applied through the receiving ledger only.","I dati di ordine e pagamento sono in sola lettura. Le quantità ricevute sono aggiornate solo tramite il registro ricezioni.")}</p></Panel>
  </>;
}



