import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Barcode, ClipboardList, FileUp, FolderOpen, LockKeyhole, PackagePlus, Search, Settings, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CrmLoading } from "@/components/ui/crm-loading";
import { useTranslation } from "@/i18n";
import { money } from "./procurement-workbench-shared";
import { catalogueGroups, catalogueReceiptUrl, supplierCatalogueUrl, recordGroup, recordGroups, type RecordGroup, type CatalogueItem } from "./supplier-catalogue";
import { readWarehouseCategory, warehouseCategoryLabel } from "./warehouse-product";

const groupKeys=Object.keys(recordGroups) as RecordGroup[];
function ReadField({label,value,red=false,weight=1}:{label:string;value?:string|number|null;red?:boolean;weight?:number}){
  return <div className="catalogue-record-field" style={{flex:weight}} data-red={red}><span>{label}</span><div title={value==null?undefined:String(value)}>{value??""}</div></div>;
}
function RecordRow({children}:{children:ReactNode}) {return <div className="catalogue-record-row">{children}</div>;}
function value(item:CatalogueItem|undefined,key:string){return item?.warehouse_attributes?.[key]??null;}
function mapped(item:CatalogueItem|undefined,key:"cost_minor"|"retail_price_minor",language:string){
  const n=item?.[key];if(n==null||!item?.currency||item.price_decimals==null)return "";
  try{return money(n,item.price_decimals,language,item.currency);}catch{return "";}
}

type Props={item?:CatalogueItem;supplier:number;supplierName:string;activeGroup:RecordGroup|"";canCost:boolean;canReceive:boolean;canOpenProduct:boolean;canImport:boolean;canProfile:boolean;canHistory:boolean;busy:boolean;error?:string;hasPrevious:boolean;hasNext:boolean;onPrevious:()=>void;onNext:()=>void;onGroup:(group:RecordGroup)=>void;onSearch:(term:string,exact:boolean)=>void;onClose:()=>void;onImport:()=>void;onProfile:()=>void;children?:ReactNode;childActive:boolean};
export function SupplierCatalogueRecord(p:Props){
  const {t,language}=useTranslation(),L=(en:string,it:string)=>language==="it"?it:en;
  const [notes,setNotes]=useState<"notes"|"supplier">("notes");
  const [find,setFind]=useState<"search"|"barcode"|null>(null),[term,setTerm]=useState("");
  const i=p.item,group=p.activeGroup||recordGroup(i?.warehouse_category??(i?catalogueGroups[i.source_group]:null));
  const titles:Record<RecordGroup,string>={frames:L("Frames & sunglasses","Montature e occhiali da sole"),ophthalmic:L("Ophthalmic lenses","Lenti oftalmiche"),contact:L("Contact lenses","Lenti a contatto"),accessories:L("Solutions & accessories","Liquidi e accessori")};
  const category=readWarehouseCategory(i?.warehouse_category),f=(en:string,it:string,v?:string|number|null,w=1,red=false)=><ReadField label={L(en,it)} value={v} weight={w} red={red}/>;
  const attr=(k:string)=>value(i,k);const priceDisabled=L("No verified value in the source catalogue","Nessun valore verificato nel catalogo origine");
  function search(kind:"search"|"barcode"){setTerm("");setFind(kind);}
  function submitSearch(){if(!term.trim())return;p.onSearch(term.trim(),find==="barcode");setFind(null);}
  return <Dialog open onOpenChange={open=>!open&&!p.childActive&&!find&&p.onClose()}><DialogContent className="crm-catalogue catalogue-record-dialog">
    <DialogHeader><DialogTitle>{L("Supplier catalogue - barcode","Listino - barcode")}</DialogTitle><DialogDescription className="sr-only">{t("catalogue.subtitle")}</DialogDescription></DialogHeader>
    <div className="catalogue-record-title">{L("Supplier catalogue - barcode","Listino - barcode")}</div>
    <div className="catalogue-record-tabs" role="group" aria-label={L("Product categories","Categorie prodotto")}>{groupKeys.map(k=><button key={k} aria-pressed={group===k} data-active={group===k} onClick={()=>p.onGroup(k)}>{titles[k]}</button>)}</div>
    <DialogBody className="catalogue-record-body"><div className="catalogue-record-fields">
      <RecordRow>{f("Barcode","Codice a barre",i?.barcode,1.5)}{f("SKU / source key","SKU / codice origine",i?.source_key,2.2)}{f("Internal code","Codice interno",null,1.4)}<strong className="catalogue-record-category">{group?titles[group]:L("Catalogue item","Articolo catalogo")}</strong></RecordRow>
      <RecordRow>{f("Supplier","Fornitore",p.supplierName,2.8)}{f("Brand","Marca",i?.brand??i?.brand_code,2.1)}{f("Collection","Linea",null,2.1)}</RecordRow>
      {group==="contact"?<>
        <RecordRow>{f("Product","Prodotto",i?.name,3.8)}{f("Pack","Confezione",attr("lenses_per_box"),1)}{f("Duration","Durata",attr("replacement_frequency"),1.8)}</RecordRow>
        <RecordRow>{f("BC 1","RB 1",attr("base_curve"))}{f("BC 2","RB 2")}{f("Diameter","Diametro",attr("diameter"))}{f("Sphere","Sfera",attr("sphere"))}{f("Cylinder","Cilindro",attr("cylinder"))}{f("Axis","Asse",attr("axis"))}{f("Add","Add.",attr("addition"))}{f("Family","Famiglia")}{f("Lens type","Tipo lente",attr("lens_type"),1.8)}</RecordRow>
        <RecordRow>{f("Colour","Colore",i?.color,1.4)}{f("% colour","% Col.")}{f("Geometry","Geometria",attr("geometry"),1.2)}{f("Material","Materiale",attr("material"),1.4)}{f("Description","Descrizione",i?.name,2.1)}</RecordRow>
      </>:group==="ophthalmic"?<>
        <RecordRow>{f("Product","Prodotto",i?.name,3.2)}{f("Lens type","Tipo lente",attr("lens_type"),1.8)}{f("Index","Indice",attr("refractive_index"))}</RecordRow>
        <RecordRow>{f("Sphere","Sfera",attr("sphere"))}{f("Cylinder","Cilindro",attr("cylinder"))}{f("Axis","Asse",attr("axis"))}{f("Addition","Addizione",attr("addition"))}{f("Diameter","Diametro",attr("diameter"))}{f("Material","Materiale",attr("material"),1.5)}</RecordRow>
        <RecordRow>{f("Coatings","Trattamenti",attr("coatings"),2)}{f("Photochromic","Fotocromatica",attr("photochromic"),1.4)}{f("Description","Descrizione",i?.name,3)}</RecordRow>
      </>:group==="accessories"?<>
        <RecordRow>{f("Product","Prodotto",i?.name,3)}{f("Model","Modello",i?.model,2)}{f("Colour","Colore",i?.color,1.5)}</RecordRow>
        <RecordRow>{f("Type","Tipo",attr("subcategory"),2)}{f("Pack size","Confezione",attr("pack_size"),1.5)}{f("Volume","Volume",attr("volume"),1)}{f("Description","Descrizione",i?.colour_description,3)}</RecordRow>
      </>:<>
        <RecordRow>{f("Model","Modello",i?.model,2.6)}{f("Colour","Colore",i?.color,1.6)}{f("Size","Cal.",i?.frame_size,.6)}{f("Bridge","Ponte",i?.bridge_size,.55)}{f("Temple","Asta",i?.temple_length,.55)}{f("Material","Materiale",attr("material"),1.3)}</RecordRow>
        <RecordRow>{f("Lens type","Tipo lenti",attr("lens_type"),1.4)}{f("Lens colour","Colore lenti",attr("lens_colour"),1.4)}{f("Gender","Utente",attr("gender"),1.3)}{f("Mounting","Montaggio",attr("mounting_type"),1.3)}{f("Category","Cat.",category?warehouseCategoryLabel(category,language):i?t("catalogue.noneMapped"):null,1.5)}{f("Polarisation","Polariz.",attr("polarisation"),1.1)}</RecordRow>
      </>}
      <RecordRow>{f("Personal code","Personale",null,1.1)}{f("Source date","Data origine",i?.source_date,1.2)}{f("Revision","Revisione",i?.version,1.2)}{f("Source group","Gruppo origine",i?.source_group,1.2)}{f("Link status","Stato",i?(i.product_id?t("catalogue.linked"):t("catalogue.catalogueOnly")):null,1.2)}</RecordRow>
      <RecordRow>{f("Purchase price","Prezzo acquisto",p.canCost?mapped(i,"cost_minor",language):i?L("Restricted","Riservato"):null,1.4)}{f("Markup %","Ric. %",null,.8)}{f("Price A (raw)","Prezzo A (grezzo)",p.canCost?i?.price_a_raw:null,1.3)}{f("Price B (raw)","Prezzo B (grezzo)",p.canCost?i?.price_b_raw:null,1.3)}{f("VAT %","IVA %",p.canCost&&i?.vat_basis_points!=null?i.vat_basis_points/100:null,.7)}{f("Retail price","Prezzo vendita",p.canCost?mapped(i,"retail_price_minor",language):i?L("Restricted","Riservato"):null,1.4,true)}</RecordRow>
      <div className="catalogue-record-notes-tabs" role="group" aria-label={L("Record information","Informazioni articolo")}><button data-active={notes==="notes"} aria-pressed={notes==="notes"} onClick={()=>setNotes("notes")}>{L("Notes","Note")}</button><button data-active={notes==="supplier"} aria-pressed={notes==="supplier"} onClick={()=>setNotes("supplier")}>{L("Supplier price lists","Listini fornitori")}</button></div>
      <div className="catalogue-record-lower"><div className="catalogue-record-memo">
        <div className="catalogue-record-permissions"><LockKeyhole size={15}/>{p.canCost?L("Financial access authorised","Accesso finanziario autorizzato"):L("Financial fields restricted","Campi finanziari riservati")}</div>
        <div className="catalogue-record-note"><span>{notes==="notes"?L("Notes","Note"):L("Supplier price lists","Listini fornitori")}</span><div>{p.busy?<CrmLoading label={t("common.loading")}/>:p.error?<p role="alert">{p.error}</p>:i?<>{notes==="notes"?<><p>{i.name}</p>{i.colour_description&&<p>{i.colour_description}</p>}{attr("notes")&&<p>{attr("notes")}</p>}<p>{t("catalogue.sourceKey")}: {i.source_key}</p></>:<><p>{p.supplierName}</p><p>{p.canCost?t("catalogue.rawNotice"):L("Only authorised operators can view prices.","Solo gli operatori autorizzati possono visualizzare i prezzi.")}</p>{p.canCost&&(!mapped(i,"cost_minor",language)||!mapped(i,"retail_price_minor",language))&&<p>{priceDisabled}</p>}</>}</>:<p role="status">{t("catalogue.countZero")}</p>}</div></div>
      </div><div className="catalogue-record-image"><PackagePlus size={38} aria-hidden="true"/><strong>{L("Product image","Immagine prodotto")}</strong><span>{L("No image supplied by the DAT source.","Nessuna immagine fornita dalla sorgente DAT.")}</span></div></div>
      <div className="catalogue-record-safety">{L("Supplier catalogue data is read-only. Stock is updated through confirmed incoming deliveries.","I dati del listino sono di sola lettura. Il magazzino si aggiorna con la conferma dei DDT in entrata.")}</div>
      </div><aside className="catalogue-record-rail" aria-label={L("Actions","Azioni")}>
      <div className="catalogue-record-arrows"><button title={t("common.previous")} aria-label={t("common.previous")} disabled={!p.hasPrevious||p.busy} onClick={p.onPrevious}><ArrowUp/></button><button title={t("common.next")} aria-label={t("common.next")} disabled={!p.hasNext||p.busy} onClick={p.onNext}><ArrowDown/></button></div>
      <button onClick={()=>search("search")}><Search/>{L("Search","Ricerca")}</button><button onClick={()=>search("barcode")}><Barcode/>{L("Barcode","Codice")}</button>
      {p.canOpenProduct&&i?.product_id&&<Link to={"/products/"+i.product_id}><FolderOpen/>{L("Open product","Apri articolo")}</Link>}
      {p.canReceive&&<Link to={catalogueReceiptUrl(p.supplier,i?.barcode)}><PackagePlus/>{L("Receive","Ricevi")}</Link>}
      {p.canProfile&&<button onClick={p.onProfile}><Settings/>{L("Profile","Profilo")}</button>}
      {p.canHistory&&<Link to={supplierCatalogueUrl(p.supplier,true)}><ClipboardList/>{L("History","Storico")}</Link>}
      {p.canImport&&<button data-primary="true" onClick={p.onImport}><FileUp/>{L("Import","Importa")}</button>}
      <button className="catalogue-record-close" onClick={p.onClose}><X/>{t("common.close")}</button>
    </aside></DialogBody>
    {find&&<Dialog open onOpenChange={open=>!open&&setFind(null)}><DialogContent className="catalogue-find-dialog"><DialogHeader><DialogTitle>{find==="barcode"?L("Search by barcode","Ricerca per codice a barre"):L("Search catalogue","Ricerca listino")}</DialogTitle></DialogHeader><DialogBody><form className="catalogue-find-form" onSubmit={e=>{e.preventDefault();submitSearch();}}><label><span>{find==="barcode"?L("Barcode","Codice a barre"):t("catalogue.itemSearch")}</span><input autoFocus value={term} onChange={e=>setTerm(e.target.value)} maxLength={120}/></label><button type="submit" disabled={!term.trim()}><Search size={18}/>{L("Search","Ricerca")}</button><button type="button" onClick={()=>setFind(null)}><X size={18}/>{t("common.cancel")}</button></form></DialogBody></DialogContent></Dialog>}
    {p.children}
  </DialogContent></Dialog>;
}
