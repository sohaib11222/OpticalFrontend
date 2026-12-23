/** Business records use the shop's calendar date, not the operator device's date. */
export function shopCalendarToday(timezone?:string|null, now=new Date()):string {
 const options:Intl.DateTimeFormatOptions={year:"numeric",month:"2-digit",day:"2-digit",timeZone:timezone||"UTC"};
 let parts:Intl.DateTimeFormatPart[];
 try { parts=new Intl.DateTimeFormat("en-CA",options).formatToParts(now); }
 catch { parts=new Intl.DateTimeFormat("en-CA",{...options,timeZone:"UTC"}).formatToParts(now); }
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return get("year")+"-"+get("month")+"-"+get("day");
}
