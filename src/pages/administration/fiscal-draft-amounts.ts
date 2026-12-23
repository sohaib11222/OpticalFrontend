export type FiscalLineInput = { description: string; quantity: string; unitNet: string; vatPercent: string };
const MAX = 9000000000000n;
export function fiscalDecimal(minor: number, digits: number): string {
  const n = String(Math.abs(minor)).padStart(digits + 1, "0");
  return (minor < 0 ? "-" : "") + (digits ? n.slice(0,-digits) + "." + n.slice(-digits) : n);
}
function parsed(value:string,digits:number):bigint|null {
  const pattern = digits ? new RegExp("^\\d{1,10}(?:\\.\\d{1," + digits + "})?$") : /^\d{1,10}$/;
  if(!pattern.test(value))return null;
  const [major,decimal=""]=value.split(".");
  return BigInt(major) * 10n**BigInt(digits) + BigInt(decimal.padEnd(digits,"0") || "0");
}
export function fiscalLineTotal(line:FiscalLineInput,digits:number) {
  if(!line.description.trim() || !/^\d{1,7}$/.test(line.quantity) || +line.quantity<1 || +line.quantity>1000000) return null;
  const unit=parsed(line.unitNet,digits);const rate=parsed(line.vatPercent,2);
  if(unit===null || rate===null || rate>10000n || unit>MAX) return null;
  const net=unit*BigInt(line.quantity); const vat=(net*rate+5000n)/10000n; const gross=net+vat;
  if(gross>MAX)return null;
  return {net:Number(net),vat:Number(vat),gross:Number(gross),vatBasisPoints:Number(rate)};
}
export function fiscalDraftTotals(lines:FiscalLineInput[],digits:number) {
  if(!lines.length||lines.length>100)return null;
  let net=0n,vat=0n;
  const amounts=lines.map(line=>fiscalLineTotal(line,digits));
  for(const row of amounts) { if(!row)return null;net+=BigInt(row.net);vat+=BigInt(row.vat); }
  if(net+vat>MAX)return null;
  return {net:Number(net),vat:Number(vat),gross:Number(net+vat),rows:amounts as NonNullable<ReturnType<typeof fiscalLineTotal>>[]};
}
