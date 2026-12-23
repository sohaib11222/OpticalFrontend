import { canonicalGtin, exactReceiptIdentity } from "../administration/supplier-receipt-scan.ts";

type Identity = {id:number; sku?:string|null; barcode?:string|null; internal_code?:string|null; internal_barcode?:string|null};
export function warehouseRecordUrl(id:number, tab?:string) {
  return "/products/"+id+"?warehouse=1"+(tab ? "&tab="+encodeURIComponent(tab) : "");
}
/** Query all possible printed GTIN forms via the existing catalog search, then require exact canonical identification. */
export function warehouseLookupTerm(value:string):string|null {
  const s=value.trim();
  if(!s || s.length>100 || /[\x00-\x1f\x7f]/.test(s)) return null;
  const gtin=canonicalGtin(s);
  return gtin ? gtin.replace(/^0+/,"").padStart(8,"0") : s;
}
export function warehouseLookupMatches<T extends Identity>(code:string, products:T[]) {
  return [...new Map(products.filter(p => exactReceiptIdentity(code,p.sku,p.barcode,p.internal_code,p.internal_barcode)).map(p=>[p.id,p])).values()];
}
type Balance = {product_id:number;on_hand:number;reserved:number;available:number;incoming:number;net_sold:number;last_purchase_at:string|null;last_sale_at:string|null};
export function warehouseProductMetrics(product:number, rows:Balance[]) {
  const selected=rows.filter(row=>row.product_id===product);
  const latest=(key:"last_purchase_at"|"last_sale_at")=>selected.map(x=>x[key]).filter((x):x is string=>!!x).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]??null;
  return {
    onHand:selected.reduce((sum,x)=>sum+x.on_hand,0),reserved:selected.reduce((sum,x)=>sum+x.reserved,0),
    available:selected.reduce((sum,x)=>sum+x.available,0),incoming:selected.reduce((sum,x)=>sum+x.incoming,0),
    netSold:selected.reduce((sum,x)=>sum+x.net_sold,0),lastPurchase:latest("last_purchase_at"),lastSale:latest("last_sale_at"),
  };
}
