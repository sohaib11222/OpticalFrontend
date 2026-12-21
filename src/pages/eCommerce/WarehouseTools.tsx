import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import { code39 } from "./warehouse-barcode";
import "./warehouse-tools.css";

type Row = { row: number; sku: string; name: string; action: "create"|"update"; errors: string[] };
type Review = { token: string; headers: string[]; rows: Row[] };
type Result = { created: number; updated: number };
type LabelProduct = { id: number; sku: string; name: string; barcode: string | null; internal_barcode: string | null };

function download(name: string, value: string) {
  const url = URL.createObjectURL(new Blob([value], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WarehouseImportExport() {
  const { user } = useSession();
  const { language, translateError } = useTranslation();
  const tr = (en: string,it: string) => language === "it" ? it : en;
  const read=user?.permissions.includes("products.read"), write=user?.permissions.includes("products.write"), exp=user?.permissions.includes("products.export");
  const [file,setFile] = useState<File|null>(null);
  const [review,setReview] = useState<Review|null>(null);
  const [selected,setSelected] = useState<number[]>([]);
  const [result,setResult] = useState<Result|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function run(action: "preview"|"commit"|"export") {
    if (busy) return;
    setBusy(true);setError("");
    try {
      if (action==="preview" && file) {
        const body=new FormData();body.append("file",file);
        const next=await api.request<Review>("/warehouse/import/preview",{method:"POST",body});
        setReview(next);setSelected([]);setResult(null);
      } else if (action==="commit" && review && selected.length) {
        setResult(await api.post<Result>("/warehouse/import/commit",{token:review.token,rows:selected}));
      } else if (action==="export") {
        const response=await api.request<{filename:string;csv:string}>("/record-output/products?purpose=export");
        download(response.filename,response.csv);
      }
    } catch (e) {setError(e instanceof Error ? translateError(e.message) : tr("The Warehouse request failed.","Operazione di magazzino non riuscita."));}
    finally {setBusy(false);}
  }
  return <InventoryOperationsFrame current="operations" title={tr("Product import and export","Importazione ed esportazione prodotti")}
    actions={read && <div className="warehouse-tool-actions">
      {write && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>download("warehouse-product-template.csv","sku,name,category,brand,model,color,price,barcode,description,warehouse_category\r\n")}>{tr("Download template","Scarica modello")}</Button>}
      {exp && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void run("export")}>{tr("Export catalog CSV","Esporta catalogo CSV")}</Button>}
    </div>}>
    {!read || (!write && !exp) ? <p role="alert">{tr("This action is not available with your permissions.","Operazione non consentita.")}</p> : <>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {write && <>
        <p>{tr("Upload CSV or Excel (.xlsx) using the template (100 rows maximum). Enter existing category names exactly. Keep barcodes as text in Excel. The import never changes stock.","Carica un file CSV o Excel (.xlsx) usando il modello (massimo 100 righe). Usa i nomi esatti delle categorie. In Excel, inserisci i codici a barre come testo. L'importazione non modifica le scorte.")}</p>
        <form className="warehouse-tool-toolbar" onSubmit={e=>{e.preventDefault();void run("preview");}}>
          <label>{tr("Catalog file","File catalogo")}<Input type="file" accept=".csv,.xlsx" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setReview(null);setSelected([]);setResult(null);setError("");}}/></label>
          <Button type="submit" size="sm" disabled={!file||busy}>{tr("Preview and match","Anteprima e abbinamento")}</Button>
        </form>
        {review && !result && <section aria-label={tr("Review rows","Controlla righe")}>
          <p>{tr("Column mapping","Mappatura colonne")}: {review.headers.join(", ")}</p>
          <p>{tr("Select the rows to create or update. Leave unwanted rows unchecked.","Seleziona le righe da creare o aggiornare. Lascia deselezionate le altre.")}</p>
          <div className="warehouse-tool-table"><table>
            <thead><tr>{[tr("Select","Seleziona"),tr("Row","Riga"),"SKU",tr("Product","Prodotto"),tr("Action","Azione"),tr("Review","Verifica")].map(v=><th key={v}>{v}</th>)}</tr></thead>
            <tbody>{review.rows.map(row=><tr key={row.row}>
              <td><input type="checkbox" aria-label={tr("Select row ","Seleziona riga ")+row.row} disabled={busy||row.errors.length>0} checked={selected.includes(row.row)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,row.row]:ids.filter(id=>id!==row.row))}/></td>
              <td>{row.row}</td><td>{row.sku}</td><td>{row.name}</td><td>{row.action==="create"?tr("Create","Crea"):tr("Update","Aggiorna")}</td>
              <td>{row.errors.length?row.errors.map(translateError).join(" "):tr("Ready","Pronta")}</td>
            </tr>)}</tbody></table></div>
          <Button type="button" size="sm" disabled={!selected.length||busy} onClick={()=>void run("commit")}>{tr("Commit selected rows","Conferma righe selezionate")} ({selected.length})</Button>
        </section>}
        {result && <p role="status">{tr("Created","Creati")}: {result.created}. {tr("Updated","Aggiornati")}: {result.updated}.</p>}
      </>}
    </>}
  </InventoryOperationsFrame>;
}

export function WarehouseLabelPrinter() {
  const {user}=useSession();
  const {language}=useTranslation();
  const tr=(en:string,it:string)=> language==="it"?it:en;
  const [params] = useSearchParams();
  const initial = params.get("product");
  const [search,setSearch] = useState("");
  const [term,setTerm] = useState("");
  const [selected,setSelected] = useState<LabelProduct[]>([]);
  const [copies,setCopies] = useState(1);
  const allowed=!!user?.permissions.includes("products.read") && (user.permissions.includes("products.print")||user.permissions.includes("stock.print"));
  const list=useApiResource<{data:LabelProduct[]}>(allowed?"/products?per_page=20&"+new URLSearchParams({search:term}):null);
  const direct=useApiResource<{data:LabelProduct}>(allowed&&initial&&/^\d+$/.test(initial)?"/products/"+initial:null);
  const products=direct.data?.data?[direct.data.data,...(list.data?.data??[]).filter(p=>p.id!==direct.data?.data.id)]:(list.data?.data??[]);
  const labels=selected.flatMap(p=>{const value=p.barcode||p.internal_barcode||"";const bars=code39(value); return bars?Array.from({length:copies},(_,i)=>({key:p.id+"-"+i,name:p.name,value,bars})):[];});
  return <InventoryOperationsFrame current="operations" title={tr("Barcode label printing","Stampa etichette a codice a barre")}
    actions={allowed&&<Button size="sm" type="button" disabled={!labels.length} onClick={()=>window.print()}>{tr("Print labels","Stampa etichette")}</Button>}>
    {!allowed ? <p role="alert">{tr("Barcode label printing is not included in your permissions.","Stampa etichette non consentita.")}</p> : <>
      <p>{tr("Labels use Code 39 and preserve the exact saved code. Use actual-size printing, then scan a test label before printing in bulk.","Le etichette usano Code 39 e mantengono il codice salvato. Stampa in dimensioni reali e verifica un'etichetta prima di stamparne altre.")}</p>
      <form className="warehouse-tool-toolbar" onSubmit={e=>{e.preventDefault();setTerm(search.trim());}}><label>{tr("Find product","Trova prodotto")}<Input value={search} onChange={e=>setSearch(e.target.value)}/></label><Button size="sm" type="submit">{tr("Search","Cerca")}</Button></form>
      <div className="warehouse-tool-table"><table><thead><tr><th>{tr("Select","Seleziona")}</th><th>SKU</th><th>{tr("Product","Prodotto")}</th><th>{tr("Barcode","Codice a barre")}</th></tr></thead>
        <tbody>{products.map(p=>{const code=p.barcode||p.internal_barcode||"";return <tr key={p.id}><td><input aria-label={p.sku} type="checkbox" disabled={!code39(code)||selected.length>=10&&!selected.some(s=>s.id===p.id)} checked={selected.some(s=>s.id===p.id)} onChange={e=>setSelected(current=>e.target.checked?[...current,p]:current.filter(s=>s.id!==p.id))}/></td><td>{p.sku}</td><td><Link to={"/products/"+p.id}>{p.name}</Link></td><td>{code || tr("No printable code","Nessun codice stampabile")}</td></tr>;})}</tbody>
      </table></div>
      {!products.length && <p role="status">{tr("No products found.","Nessun prodotto trovato.")}</p>}
      <label>{tr("Copies per label (max. 20)","Copie per etichetta (max. 20)")}<Input type="number" min={1} max={20} value={copies} onChange={e=>setCopies(Math.min(20,Math.max(1,Math.trunc(Number(e.target.value)||1))))}/></label>
      <p>{tr("Label format: 60 × 30 mm","Formato: 60 × 30 mm")}. {labels.length} {tr("labels","etichette")}.</p>
      {!!labels.length && <div className="warehouse-label-preview" aria-label={tr("Print preview","Anteprima di stampa")}>{labels.map(({key,name,value,bars})=><article key={key} className="warehouse-label"><strong>{name}</strong><svg role="img" aria-label={value} viewBox={"0 0 "+bars.width+" 40"} preserveAspectRatio="none">{bars.bars.map(bar=><rect key={bar.x} x={bar.x} y={0} width={bar.w} height={40}/>)}</svg><span>{value}</span></article>)}</div>}
    </>}
  </InventoryOperationsFrame>;
}

