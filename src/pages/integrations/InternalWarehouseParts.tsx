
import { cloneElement, isValidElement, useCallback, type ReactElement, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { useTranslation } from "@/i18n";
import { CrmLoading } from "@/components/ui/crm-loading";
import { safePhotoUrl, type Paginator, type Place } from "./internal-warehouse";

export function useWarehouseCopy() {
  const state = useTranslation();
  const l=useCallback((en: string,it: string)=>state.language==="it"?it:en,[state.language]); return { ...state, l };
}
export function Command({ children, onClick, disabled, primary, label }: { children: ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean; label?: string }) {
  return <button type="button" className={"crm-vista-button" + (primary ? " primary" : "")} aria-label={label} disabled={disabled} onClick={onClick}>{children}</button>;
}
export function Panel({ title, children, className = "" }: { title: ReactNode; children: ReactNode; className?: string }) {
  return <section className={"crm-vista-panel " + className}><h2 className="crm-home-band">{title}</h2><div>{children}</div></section>;
}
export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  const control=typeof label==="string"&&isValidElement(children)?cloneElement(children as ReactElement<{ "aria-label"?: string }>,{"aria-label":label}):children; return <label className="crm-vista-field"><span>{label}</span>{control}</label>;
}
export function Readout({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className="crm-vista-field"><span>{label}</span><strong>{children}</strong></div>;
}
export function Photo({ url, name }: { url: unknown; name: string }) {
  const { l } = useWarehouseCopy();
  const safe = safePhotoUrl(url);
  return <div className="crm-iw-photo" aria-label={name}>{safe ? <img src={safe} alt={name} loading="lazy" referrerPolicy="no-referrer" /> : <ImageOff aria-label={l("No image supplied", "Immagine non fornita")} />}</div>;
}
export function MoneyValue({ value, currency = "EUR" }: { value: unknown; currency?: string }) {
  // Preserve exact source precision, never substitute zero for an unknown amount.
  return <>{(typeof value === "string" || typeof value === "number") && /^\d+(\.\d{1,2})?$/.test(String(value)) ? currency + " " + String(value) : "—"}</>;
}
export function Status({ status }: { status?: string | null }) {
  const { l } = useWarehouseCopy();
  const labels: Record<string, [string,string]> = {
    pending:["Pending","In attesa"], confirmed:["Confirmed","Confermato"], processing:["Processing","In lavorazione"],
    shipped:["Shipped","Spedito"], delivered:["Delivered","Consegnato"], cancelled:["Cancelled","Annullato"],
    paid:["Paid","Pagato"], refunded:["Refunded","Rimborsato"], in_stock:["In stock","Disponibile"],
    out_of_stock:["Out of stock","Esaurito"], available:["Available","Disponibile"], unavailable:["Unavailable","Non disponibile"],
    received:["Received","Ricevuto"], partially_received:["Partially received","Ricevuto parzialmente"], mapped:["Mapped","Associato"],
    candidate:["Candidate","Candidato"], active:["Active","Attivo"], draft:["Draft","Bozza"], archived:["Archived","Archiviato"], review_required:["Review required","Da verificare"], 
  };
  const tones: Record<string,string> = { paid:"good", delivered:"good", received:"good", in_stock:"good", available:"good", mapped:"good", pending:"warn", confirmed:"warn", processing:"warn", shipped:"warn", partially_received:"warn", candidate:"warn", review_required:"warn", cancelled:"bad", refunded:"bad", unavailable:"bad", out_of_stock:"bad" };
  return <span className={"crm-iw-status " + (tones[status ?? ""] ?? "")}>{status ? labels[status] ? l(...labels[status]) : status : "—"}</span>;
}
export function Table({ headers, label, children }: { headers: ReactNode[]; label: string; children: ReactNode }) {
  return <div className="crm-vista-table" tabIndex={0} role="region" aria-label={label}><table aria-label={label}><thead><tr>{headers.map((header,index) => <th key={index} scope="col">{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
export function Pager<T>({ page, setPage, data, loading }: { page: number; setPage:(page:number)=>void; data?: Paginator<T>; loading:boolean }) {
  const { t } = useTranslation();
  return <div className="crm-vista-pager crm-vista-summary">
    <span>{data ? t("common.recordsAndPage", { total:data.total, page:data.current_page, last:data.last_page }) : t("common.pageOf", { page, total:page })}</span>
    <Command disabled={page<=1||loading} onClick={()=>setPage(page-1)}>{t("common.previous")}</Command>
    <Command disabled={!data||page>=data.last_page||loading} onClick={()=>setPage(page+1)}>{t("common.next")}</Command>
  </div>;
}
export function Loading({ label }: {label?: string}) { const {t}=useTranslation(); return <CrmLoading label={label || t("common.loading")} variant="inline" />; }
export function Failure({ message, retry }: {message: string; retry?:()=>void}) {
  const {t,translateError}=useTranslation();
  return <div className="crm-vista-alert" role="alert">{translateError(message)} {retry&&<Command onClick={retry}>{t("common.retry")}</Command>}</div>;
}
export function placeName(value: Place | string | null | undefined) { return typeof value === "string" ? value : value?.name ?? "—"; }
export function Details({ values }: {values: Array<[ReactNode,ReactNode]>}) {
  return <dl className="crm-vista-detail-fields">{values.map(([label,value],i)=><div key={i}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>)}</dl>;
}


