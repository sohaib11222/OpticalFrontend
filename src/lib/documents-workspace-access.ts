/** Existing business-authority gates; the navbar never grants additional API access. */
export const fiscalDocumentKinds = ["retail_invoice","wholesale_invoice","sales_credit_note","professional_receipt"] as const;
export type FiscalDocumentKind = typeof fiscalDocumentKinds[number];
export const isFiscalKind = (type:string):type is FiscalDocumentKind => (fiscalDocumentKinds as readonly string[]).includes(type);
export function documentsAccess(permissions:readonly string[] = [], role?:string|null) {
 const can=(p:string)=>permissions.includes(p);
 const action=(p:string,fallback:string)=>can(p)||(!role?.startsWith("operator_")&&can(fallback));
 const accounting=can("financial.accounting")&&can("accounting.read");
 const fiscal=can("financial.accounting")&&can("fiscal.read");
 const supplierFinance=accounting&&can("financial.cost");
 const procurement=can("procurement.read");
 const receive=procurement&&can("stock.read");
 const archive=can("files.read");
 const readType=(type:string,canonicalFiscal=false)=>{
  if(type==="incoming_ddt")return accounting||receive;
  if(type==="purchase_order")return procurement;
  if(type==="purchase_invoice"||type==="purchase_credit_note")return supplierFinance;
  if(isFiscalKind(type))return canonicalFiscal?fiscal:accounting&&fiscal;
  return accounting;
 };
 const createType=(type:string,canonicalFiscal=false)=>{
  if(!readType(type,canonicalFiscal))return false;
  if(type==="incoming_ddt")return can("procurement.write")&&can("stock.write")&&action("procurement.receive","procurement.write");
  if(type==="purchase_order")return can("procurement.write")&&action("procurement.create","procurement.write")&&can("financial.cost")&&can("suppliers.read")&&can("stock.read")&&can("products.read");
  if(isFiscalKind(type)&&canonicalFiscal)return can("fiscal.write")&&action("fiscal.create","fiscal.write");
  if(isFiscalKind(type)&&!canonicalFiscal&&!can("fiscal.write"))return false;
  return can("accounting.write")&&action("accounting.create","accounting.write");
 };
 return {archive,accounting,fiscal,supplierFinance,procurement,receive,business:accounting||fiscal||procurement,readType,createType};
}
export const canOpenDocuments=(permissions:readonly string[]=[])=>{const a=documentsAccess(permissions);return a.archive||a.business};
