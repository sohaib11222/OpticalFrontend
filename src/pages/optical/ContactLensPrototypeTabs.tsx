import type { ReactNode } from "react";
import "./contact-lens-prototype.css";

type Eye = "dx" | "sx";
type CheckEntry = { data: string; commento: string; es: boolean; sostituzione: boolean };
type Checks = Record<Eye, CheckEntry[]>;
type Fields = Record<string, string | boolean>;
type Props = {
  tab: 2 | 3 | 4 | 5; it: boolean; editing: boolean; fields: Fields;
  update: (patch: Fields) => void; controls: Checks; updateControls: (next: Checks) => void;
  goTo: (tab: number) => void; notify: (message: string) => void;
  confirmAction: (message: string, action: () => void) => void;
  canPrint?: boolean; openDocuments?: () => void; catalog?: (eye: Eye, prefix: "len" | "for") => void;
};
type Pair = [string, string];
type Kind = "text" | "number" | "date" | "textarea" | "select";
type Def = [string, string, string, Kind?, Pair[]?];
const eyes: Eye[] = ["dx", "sx"];
const types: Pair[] = [["Morbida","Soft"],["Morbida torica","Soft toric"],["Multifocale","Multifocal"],["Rigida gas permeabile","Rigid gas permeable"],["Sclerale","Scleral"],["Altra","Other"]];
const durations: Pair[] = [["Giornaliera","Daily"],["Quindicinale","Fortnightly"],["Mensile","Monthly"],["Trimestrale","Quarterly"],["Annuale","Annual"],["Su misura","Custom"]];
const bases: Pair[] = [["Interna","In"],["Esterna","Out"],["Alta","Up"],["Bassa","Down"]];
const lensRows: Def[][] = [
 [["rxs","SFERA","SPHERE","number"],["rxc","CIL.","CYL.","number"],["rxa","AX","AXIS","number"],["rxadd","ADD.","ADD.","number"],["rxpris","PRIS.","PRISM","number"],["rxbase","BASE","BASE","select",bases]],
 [["rb1","R.B.1","B.C.1","number"],["rb2","R.B.2","B.C.2","number"],["diam","Diam.","Diam.","number"],["zo","Z.O.","O.Z.","number"],["flangia","Flangia","Flange"],["varie","Varie","Other"]],
 [["s","Sfera","Sphere","number"],["c","Cilindro","Cylinder","number"],["a","Asse","Axis","number"],["add","Add.","Add.","number"],["tipo","Tipo lente","Lens type","select",types]],
 [["barcode","Codice a barre","Barcode"],["marca","Marca","Brand"]],
 [["prodotto","Prodotto","Product"],["durata","Durata","Duration","select",durations]],
 [["fornitore","Fornitore","Supplier"],["lotto","Lotto","Lot"],["scadenza","Scadenza","Expiry","date"]],
 [["materiale","Materiale","Material"],["colore","Colore","Colour"],["ce","CE","CE","select",[["Sì","Yes"],["No","No"],["N/A","N/A"]]],["prezzo","Prezzo","Price","number"]],
];
const lensTail: Def[] = [["note","Note","Notes","textarea"],["visnat","Nat.","Unaided"],["viscorr","Corr.","Corrected"]];
const supplyRows: Def[][] = [
 [["barcode","Barcode","Barcode"]],
 [["tipo","Tipo lenti","Lens type","select",types],["geometria","Geometria","Geometry"],["famiglia","Famiglia","Family"]],
 [["durata","Durata","Duration","select",durations],["marca","Marchio","Brand"]],
 [["prodotto","Prodotto","Product"],["conf","Conf.","Pack","number"]],
 [["descrizione","Descrizione","Description"]],
 [["lotto","Lotto","Lot"],["qta","Q.tà","Qty","number"],["prezzo","Prezzo","Price","number"],["sc","Sc. %","Disc. %","number"]],
 [["sconto","Sconto","Discount","number"],["fornitore","Fornitore","Supplier"]],
 [["stato","Stato","Status","select",[["Da ordinare","To order"],["Ordinato","Ordered"],["Disponibile","Available"],["Consegnato","Delivered"]]]],
];
const serviceDefs: Def[] = [["barcode","Barcode","Barcode"],["descr","Descrizione","Description"],["lotto","Lotto","Lot"],["qta","Q.tà","Qty","number"],["prezzo","Prezzo","Price","number"],["sc","Sc.%","Disc. %","number"],["civa","C.IVA","VAT code"],["iva","IVA","VAT","number"]];
const lensKeys = new Set([...lensRows.flat(),...lensTail].map(d => d[0]));
const transferKeys = supplyRows.flat().map(d => d[0]).filter(k => lensKeys.has(k));
const serviceRowKey = (index: number) => "serv_" + index + "_barcode";

export default function ContactLensPrototypeTabs({ tab, it, editing, fields, update, controls, updateControls, goTo, notify, confirmAction, canPrint, openDocuments, catalog }: Props) {
  const filename = String(fields.conf_file ?? "");
  const tr = (a: string, b: string) => it ? a : b;
  const value = (id: string) => String(fields[id] ?? "");
  const n = (id: string) => Number(value(id)) || 0;
  const amount = (x: number) => x.toFixed(2);
  const field = (p: string, [key,a,b,type = "text",options]: Def, computed?: string) => {
    const id = p + "_" + key;
    const change = (v: string) => update({ [id]: v });
    return <div className="cl-proto-field" key={id}><label htmlFor={id}>{tr(a,b)}</label>
      {type === "select" ? <select id={id} value={value(id)} disabled={!editing} onChange={e => change(e.target.value)}><option value="" />{options?.map(([i,en]) => <option key={i} value={i}>{tr(i,en)}</option>)}</select>
      : type === "textarea" ? <textarea id={id} value={value(id)} readOnly={!editing} onChange={e => change(e.target.value)} />
      : <input id={id} value={computed ?? value(id)} readOnly={computed !== undefined || !editing} type={type} step={type === "number" ? "any" : undefined} onChange={e => change(e.target.value)} />}
    </div>;
  };
  const row = (p: string, ds: Def[], values?: Record<string,string>) => <div className="cl-proto-row" style={{gridTemplateColumns:"repeat(" + ds.length + ",minmax(0,1fr))"}}>{ds.map(d => field(p,d,values?.[d[0]]))}</div>;
  const box = (id: string, a: string,b: string) => <label className="cl-proto-check"><input id={id} type="checkbox" checked={fields[id] === true} disabled={!editing} onChange={e => update({ [id]:e.target.checked })} />{tr(a,b)}</label>;
  const btn = (a: string,b: string,click:()=>void, disabled = !editing) => <button type="button" disabled={disabled} onClick={click}>{tr(a,b)}</button>;
  const band = (a:string,b:string) => <h3 className="cl-proto-band">{tr(a,b)}</h3>;
  const panel = (eye: Eye, body: ReactNode) => <section key={eye} className="cl-proto-eye">{eye === "dx" ? band("Occhio Destro","Right Eye") : band("Occhio Sinistro","Left Eye")}{body}</section>;
  function copy(from: "len_dx" | "len", to: "len_sx" | "for", keys: Iterable<string>) {
    if (!editing) return;
    const message = from === "len_dx"
      ? tr("Copiare i campi DX in SX sostituendo i dati presenti?","Copy right-eye fields to the left eye, replacing current values?")
      : tr("Trasferire i campi corrispondenti delle lenti nella fornitura?","Copy matching lens fields into supplies?");
    confirmAction(message, () => {
      const patch: Fields = {};
      for (const key of keys) {
        if (from === "len_dx") patch[to + "_" + key] = fields[from + "_" + key] ?? "";
        else for (const e of eyes) patch[to + "_" + e + "_" + key] = fields[from + "_" + e + "_" + key] ?? "";
      }
      update(patch);
      if (to === "for") goTo(5);
      notify(tr("Dati copiati. Verificare prima della registrazione.","Fields copied. Review before saving."));
    });
  }
  if (tab === 2) return <section className="cl-proto-tab">
    <div className="cl-proto-eyes">{eyes.map((eye) => {
      const p = "len_" + eye;
      return panel(eye,<>{lensRows.map((ds,i) => <div key={i}>{row(p,ds)}</div>)}<div className="cl-proto-vision">{field(p,lensTail[0])}<div>{band("Visus","Visual acuity")}{row(p,lensTail.slice(1))}</div></div>{catalog && btn("Catalogo","Catalog",() => catalog(eye,"len"))}</>);
    })}</div>
    <div className="cl-proto-buttons">{btn("DX → SX","OD → OS",() => copy("len_dx","len_sx",lensKeys))}{btn("Crea fornitura","Create supply",() => copy("len","for",transferKeys))}</div>
  </section>;
  if (tab === 3) return <section className="cl-proto-tab">
    <div className="cl-proto-eyes">{eyes.map((eye) => {
      const p = "ctr_" + eye;
      return panel(eye,<>{row(p,[["validita","Validità","Validity"],["controlli","Controlli","Checks"],["maxrin","Max rin.","Max renewals"]])}
       <div className="cl-proto-buttons">{box(p+"_rinnovo1","Rinnovo","Renewal")}{box(p+"_rinnovo2","Rinnovo","Renewal")}</div>
       <div className="cl-proto-buttons">{box(p+"_es","Es.","Ex.")}{box(p+"_sost","Sostituzione","Replacement")}{field(p,["data","Data","Date","date"])}</div>
       {field(p,["commento","Commento","Comment","textarea"])}
       <div id={p+"_history"} className="cl-proto-history">{controls[eye].length ? controls[eye].map((c,i) => <p key={i}>{c.data || tr("Senza data","No date")} · {c.commento}{c.sostituzione ? tr(" (Sostituzione)"," (Replacement)") : ""}</p>) : tr("Nessun controllo registrato","No checks recorded")}</div></>);
    })}</div>
    {btn("Registra controllo","Record check",() => {
      const next = {dx:[...controls.dx],sx:[...controls.sx]};
      let added = false;
      for (const eye of eyes) {
        const p = "ctr_" + eye;
        const data = value(p+"_data"), commento = value(p+"_commento");
        if (data || commento) { next[eye].push({data,commento,es:fields[p+"_es"]===true,sostituzione:fields[p+"_sost"]===true}); added = true; }
      }
      if (added) updateControls(next);
      notify(added ? tr("Controllo aggiunto. Registrare la scheda per salvarlo.","Check added. Save the record to keep it.") : tr("Inserire una data o un commento.","Enter a date or comment."));
    })}
  </section>;
  if (tab === 4) return <section className="cl-proto-tab cl-proto-conformity">
    {band("Dichiarazione di conformità — BOZZA","Declaration of conformity — DRAFT")}
    <p>{tr("Dichiarazione per lenti a contatto su misura – Regolamento (UE) 2017/745.","Declaration for custom-made contact lenses – Regulation (EU) 2017/745.")}</p>
    <p>{tr("Bozza di raccolta dati. Non certifica la conformità: la dichiarazione legale deve essere verificata e rilasciata dal soggetto responsabile.","Data-collection draft only. This does not certify conformity. The responsible party must verify and issue the legal declaration.")}</p>
    {row("conf",[["numero","Numero","Number"],["data","Data","Date","date"]])}
    <div className="cl-proto-field"><label htmlFor="conf_file">{tr("File istruzioni per l’uso","Instructions for use file")}</label><input id="conf_file" type="file" disabled={!editing} onChange={e => update({conf_file:(e.target.files?.[0]?.name ?? "").slice(0,255)})} />
     <small>{filename && filename + " · "}{tr("Si salva solo il nome del file. Per caricare e scansionare il documento, usare Documenti.","Only the filename is saved. Use Documents to upload and scan the file.")}</small></div>
    {openDocuments && btn("Apri documenti","Open Documents",openDocuments,false)}
    {row("conf",[["prescr","Prescr. rilasciata da","Prescription issued by"],["datap","Data prescrizione","Prescription date","date"]])}
    {field("conf",["note","Integrazione istruzioni per l’uso","Additional instructions for use","textarea"])}
    {canPrint && btn("Stampa bozza","Print draft",()=>window.print(),false)}
  </section>;
  const indices = Object.keys(fields).map(k => /^serv_(\d+)_/.exec(k)?.[1]).filter((x): x is string => x !== undefined).map(Number);
  const serviceCount = Math.max(1,...indices.map(x=>x+1));
  const subs = eyes.map(eye=>{const p="for_"+eye;const gross=n(p+"_qta")*n(p+"_prezzo"); const discount=gross*n(p+"_sc")/100;return {discount:amount(discount), value:amount(gross-discount)};});
  const serviceTotal = amount(Array.from({length:serviceCount},(_,i)=>n("serv_"+i+"_qta")*n("serv_"+i+"_prezzo")*(1-n("serv_"+i+"_sc")/100)).reduce((a,b)=>a+b,0));
  const subtotal = Number(subs[0].value)+Number(subs[1].value)+Number(serviceTotal);
  return <section className="cl-proto-tab">
    {row("for",[["cod","Cod. fornitura","Supply code"],["n","N.","No.","number"],["durata","Durata","Duration","select",durations],["pross","Pross. fornitura","Next supply","date"],["controlli","Controlli","Checks"],["prossc","Pross. controllo","Next check","date"],["scad","Scad. contratto","Contract expiry","date"]])}
    <div className="cl-proto-supply"><div>
      <div className="cl-proto-eyes">{eyes.map((eye,idx)=>panel(eye,<>{supplyRows.map((ds,i)=><div key={i}>{row("for_"+eye,ds,{sconto:subs[idx].discount})}</div>)}{catalog && btn("Catalogo","Catalog",()=>catalog(eye,"for"))}</>))}</div>
      {band("Liquidi e servizi","Solutions and services")}
      <div className="cl-proto-services"><table><thead><tr>{serviceDefs.map(([key,a,b])=><th key={key}>{tr(a,b)}</th>)}</tr></thead><tbody>{Array.from({length:serviceCount},(_,i)=><tr key={i}>{serviceDefs.map(d=><td key={d[0]}>{field("serv_"+i,d)}</td>)}</tr>)}</tbody></table></div>
      {btn("+ Liquido / servizio","+ Solution / service",()=>update({[serviceRowKey(serviceCount)]:""}))}
      {field("for",["note","Note","Notes","textarea"])}
    </div><aside>
      {field("for",["consegna","Data consegna","Delivery date","date"])}
      {field("for",["dxval","Lente DX","Right lens","number"],subs[0].value)}
      {field("for",["sxval","Lente SX","Left lens","number"],subs[1].value)}
      {field("for",["liquidi","Liquidi e servizi","Solutions and services","number"],serviceTotal)}
      {field("for",["importo","Importo","Subtotal","number"],amount(subtotal))}
      {field("for",["sconto","Sconto €","Discount €","number"])}
      {field("for",["totale","TOTALE","TOTAL","number"],amount(subtotal-n("for_sconto")))}
      {field("for",["promo","Promozione","Promotion"])}
      {field("for",["op","Operatore","Operator"])}
      <button type="button" disabled>{tr("Invia SMS","Send SMS")}</button>
      <small>{tr("Invio SMS non disponibile. Nessun ordine viene inviato.","SMS is unavailable. No order is placed.")}</small>
      {box("for_avvisato","Avvisato","Notified")}
    </aside></div>
  </section>;
}
