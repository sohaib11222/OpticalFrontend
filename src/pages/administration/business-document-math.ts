export type EntryLine = { reference: string; description: string; quantity: string; unit_price: string; vat: string };
export function decimalMinor(value:string,digits:number):bigint|null {
  const re=new RegExp("^\\d{1,10}"+(digits?"(?:\\.\\d{1,"+digits+"})?":"")+"$");
  if(!re.test(value))return null;
  const [a,b=""]=value.split(".");
  return BigInt(a)*10n**BigInt(digits)+BigInt(b.padEnd(digits,"0")||"0");
}
function minorString(value:bigint,digits:number) { const raw=value.toString().padStart(digits+1,"0"); return digits?raw.slice(0,-digits)+"."+raw.slice(-digits):raw; }
export function totalsFor(rows:EntryLine[],digits:number) {
  let net=0n,vat=0n; let priced=0;
  for(const row of rows) {
    if(!row.description.trim()||!/^\d{1,7}$/.test(row.quantity)||Number(row.quantity)<1||Number(row.quantity)>1000000)return null;
    if(!row.unit_price) {if(row.vat)return null; continue;}
    const unit=decimalMinor(row.unit_price,digits), rate=decimalMinor(row.vat,2);
    if(unit===null||rate===null||rate>10000n)return null;
    const n=unit*BigInt(row.quantity),v=(n*rate+5000n)/10000n;
    net+=n;vat+=v;priced++;
  }
  if(priced&&priced!==rows.length||net+vat>9000000000000n)return null;
  return {net:priced?minorString(net,digits):null,vat:priced?minorString(vat,digits):null,gross:priced?minorString(net+vat,digits):null};
}
