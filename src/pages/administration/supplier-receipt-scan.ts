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

/** A presentation row represents an observed scan or explicit quantity entry, not a stock movement. */
export type ReceiptDisplayRow = {lineIndex:number;quantity:number};
export function receiptDisplayRows(lines:StagedReceiptLine[]):ReceiptDisplayRow[] {
  // A re-opened draft has canonical quantities but no historical per-scan sequence.
  // Display that actual quantity; never invent scans from the saved ledger.
  return lines.map((line,lineIndex)=>({lineIndex,quantity:Number(line.quantity)}));
}
export function removeDisplayReceiptLine<T extends StagedReceiptLine>(lines:T[],rows:ReceiptDisplayRow[],rowIndex:number):{lines:T[];rows:ReceiptDisplayRow[]} {
  const row=rows[rowIndex];const original=row&&lines[row.lineIndex];
  if(!original)return {lines,rows};
  const left=Number(original.quantity)-row.quantity;
  if(left>0)return {lines:lines.map((x,i)=>i===row.lineIndex?{...x,quantity:String(left)}:x),rows:rows.filter((_,i)=>i!==rowIndex)};
  return {lines:lines.filter((_,i)=>i!==row.lineIndex),rows:rows.filter((_,i)=>i!==rowIndex).map(x=>x.lineIndex>row.lineIndex?{...x,lineIndex:x.lineIndex-1}:x)};
}
export function stageDisplayReceiptLine<T extends StagedReceiptLine>(lines:T[],rows:ReceiptDisplayRow[],candidate:T,editRowIndex:number|null=null):{lines:T[];rows:ReceiptDisplayRow[];error?:"quantity"|"line-limit"} {
  const original=editRowIndex===null?null:rows[editRowIndex];
  const base=editRowIndex===null?{lines,rows}:removeDisplayReceiptLine(lines,rows,editRowIndex);
  // Do not attach the same saved line ID to two separate canonical lines.
  const nextCandidate=original&&base.lines.some(x=>x.id!==undefined&&x.id===candidate.id)?{...candidate,id:undefined}:candidate;
  const staged=stageReceiptLine(base.lines,nextCandidate);
  if(staged.error)return {lines,rows,error:staged.error};
  const lineIndex=staged.lines.findIndex(x=>identicalReceiptLine(x,nextCandidate));
  if(lineIndex<0)return {lines,rows,error:"quantity"};
  const next={lineIndex,quantity:Number(candidate.quantity)};
  const resultRows=[...base.rows];resultRows.splice(editRowIndex===null?resultRows.length:editRowIndex,0,next);
  return {lines:staged.lines,rows:resultRows};
}
export function validDeclaredReceiptQuantity(value:string):boolean {
  return value.trim()===""||(/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>=0&&Number(value)<=100000000);
}
export function receiptDiscrepancy(declared:number|null|undefined,actual:number):boolean {
  return declared!=null&&declared!==actual;
}

/** Redacted financial terms cannot establish that different saved line IDs have the same cost.
 * A restricted operator may increment one unambiguous saved line or edit a full saved line,
 * but may not split a saved line into new valuation identities or merge distinct hidden costs. */
export function safeHiddenCostStage(lines:StagedReceiptLine[],candidate:StagedReceiptLine,edited?:ReceiptDisplayRow|null):boolean {
  const original=edited?lines[edited.lineIndex]:undefined;
  if(original?.id!==undefined&&edited&&edited.quantity<Number(original.quantity)&&!identicalReceiptLine(original,candidate))return false;
  const matches=lines.filter(x=>x.id!==undefined&&identicalReceiptLine(x,candidate));
  return candidate.id!==undefined?!matches.some(x=>x.id!==candidate.id):matches.length<=1;
}
