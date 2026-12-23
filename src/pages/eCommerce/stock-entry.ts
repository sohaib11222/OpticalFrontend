type Matchable={sku?:string|null;barcode?:string|null;internal_barcode?:string|null;internal_code?:string|null};
export function exactStockEntryMatch(product:Matchable, raw:string){
 const code=raw.trim();
 return !!code&&[product.barcode,product.internal_barcode,product.internal_code,product.sku].some(x=>x?.toUpperCase()===code.toUpperCase());
}
export function validEntryQuantity(value:string){return /^\d+$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>0&&Number(value)<=1000000;}
