export type Method = "rid_sdd"|"riba"|"bank_transfer"|"cash_on_delivery"|"cash"|"card"|"other"|"cheque";
export type Basis = "invoice_date"|"end_of_month";
export function minor(value:string, decimals:number):number {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return NaN;
  const [whole, fraction=""]=value.trim().replace(",",".").split(".");
  if(fraction.length>decimals) return NaN;
  const n=Number(whole)*10**decimals+Number(fraction.padEnd(decimals,"0"));
  return Number.isSafeInteger(n)?n:NaN;
}
export const decimal=(value:number, decimals:number)=>(value/10**decimals).toFixed(decimals);
export function vat(net:number, rate:number){
 if(!Number.isSafeInteger(net)||net<0||!Number.isSafeInteger(rate)||rate<0||rate>10000)return NaN;
 return Number((BigInt(net)*BigInt(rate)+5000n)/10000n);
}
/** Verified list net less an explicitly supplied discount (basis points), rounded half-up per unit. */
export function discountedUnitNet(list:number, discount:number):number {
 if(!Number.isSafeInteger(list)||list<0||list>9000000000000||!Number.isSafeInteger(discount)||discount<0||discount>10000)return NaN;
 return Number((BigInt(list)*BigInt(10000-discount)+5000n)/10000n);
}
export function parseDays(text:string) {
 const list=text.trim().split(/[\/,;\s]+/);
 if(!list.length||list.length>36||list.some(s=>!/^\d+$/.test(s))) return null;
 const days=list.map(Number);
 return days.every((d,i)=>Number.isSafeInteger(d)&&d>=0&&d<=1095&&(i===0||d>days[i-1]))?days:null;
}
export function makePlan(date:string, total:number, days:number[], basis:Basis, method:Method) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isSafeInteger(total)||total<days.length||!days.length) return [];
 const anchor=new Date(date+"T00:00:00Z");
 if(!Number.isFinite(anchor.valueOf())) return [];
 const part=Math.floor(total/days.length);
 return days.map((offset,index)=>{
  const due=new Date(anchor); due.setUTCDate(due.getUTCDate()+offset);
  if(basis==="end_of_month") due.setUTCMonth(due.getUTCMonth()+1,0);
  return {due_on:due.toISOString().slice(0,10),amount_minor:index===days.length-1?total-part*(days.length-1):part,method};
 });
}


