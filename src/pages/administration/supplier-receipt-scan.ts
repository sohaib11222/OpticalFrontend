/** Scanner identity is exact, including canonical GTIN equivalents, never partial. */
export function canonicalGtin(value: string | undefined | null): string | null {
  const s=value?.trim()??"";
  if(!/^\d+$/.test(s)||![8,12,13,14].includes(s.length))return null;
  const sum=[...s.slice(0,-1)].reverse().reduce((n,v,i)=>n+Number(v)*(i%2===0?3:1),0);
  return (10-sum%10)%10===Number(s[s.length-1])?s.padStart(14,"0"):null;
}
export function exactReceiptIdentity(input:string,...keys:(string|undefined|null)[]): boolean {
  const s=input.trim().toUpperCase();
  if(!s)return false;
  const gtin=canonicalGtin(s);
  return keys.some(key=>!!key&&(key.trim().toUpperCase()===s||!!gtin&&canonicalGtin(key)===gtin));
}
export type StagedReceiptLine={id?:number;product_id:number|null;catalogue_item_id?:number;catalogue_version?:number;purchase_order_item_id:string;quantity:string;lot_number:string;expires_on:string;unit_cost:string;vat:string;retail_price?:string;description:string};
const sameVariant=(a:StagedReceiptLine,b:StagedReceiptLine)=>a.catalogue_item_id||b.catalogue_item_id
  ?a.catalogue_item_id===b.catalogue_item_id&&a.catalogue_version===b.catalogue_version
  :a.product_id===b.product_id;
const decimal=(a:string)=>a.trim()===""?null:Number(a);
export function identicalReceiptLine(a:StagedReceiptLine,b:StagedReceiptLine):boolean {
  return sameVariant(a,b)&&a.purchase_order_item_id===b.purchase_order_item_id&&a.lot_number.trim()===b.lot_number.trim()&&a.expires_on===b.expires_on&&decimal(a.unit_cost)===decimal(b.unit_cost)&&decimal(a.vat)===decimal(b.vat)&&decimal(a.retail_price??"")===decimal(b.retail_price??"")&&a.description.trim()===b.description.trim();
}
export function stageReceiptLine<T extends StagedReceiptLine>(lines:T[],candidate:T,index:number|null=null):{lines:T[];error?:"quantity"|"line-limit"} {
  const n=Number(candidate.quantity);
  if(!/^\d+$/.test(candidate.quantity)||!Number.isSafeInteger(n)||n<1||n>1000000)return {lines,error:"quantity"};
  if(index!==null)return {lines:lines.map((x,i)=>i===index?candidate:x)};
  const i=lines.findIndex(x=>identicalReceiptLine(x,candidate));
  if(i<0)return lines.length>=100?{lines,error:"line-limit"}:{lines:[...lines,candidate]};
  const quantity=Number(lines[i].quantity)+n;
  if(quantity>1000000)return {lines,error:"quantity"};
  return {lines:lines.map((x,j)=>i===j?{...x,quantity:String(quantity)}:x)};
}
