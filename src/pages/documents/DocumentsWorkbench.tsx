import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { SessionFileLink } from "@/components/SessionMedia";
import { useRef, useState, type ReactNode } from "react";
import { Download, Eye, FilePlus, FolderOpen, Search } from "lucide-react";
import { useSession } from "@/auth/session";
import CustomerPicker from "@/components/customer-picker";
import { FileCard } from "@/components/file-manager/file-card";
import UploadProcessingStatus from "@/components/UploadProcessingStatus";
import { useTranslation } from "@/i18n";
import "@/pages/dashboard/eCommerce/home-overview.css";
import type { PrivateDocument } from "../../../../contracts/documents";
import type { Page } from "../../../../contracts/customers";
import "./documents-workbench.css";

export type DocumentsView = "archive" | "customer" | "images";
const categories = ["document", "customer_image", "glasses_image"];
const allowedPreviews = ["image/png", "image/jpeg", "application/pdf"];
export function documentAccess(file: PrivateDocument | null | undefined) {
  const available = !!file && file.scan_status === "clean" && !file.archived_at;
  return { available, canPreview: available && allowedPreviews.includes(file.mime) };
}

export default function DocumentsWorkbench(p: {
  view: DocumentsView; setView: (value: DocumentsView) => void;
  search: string; setSearch: (value: string) => void;
  category: string; setCategory: (value: string) => void;
  scan: string; setScan: (value: string) => void;
  filterCustomer: number | null; setFilterCustomer: (value: number | null) => void;
  waitingForCustomer: boolean; canFindCustomer: boolean; canRead: boolean;
  archived: boolean; toggleArchived: () => void;
  grid: boolean; toggleGrid: () => void;
  page: number; setPage: (value: number) => void;
  data: Page<PrivateDocument> | null; error: string; loading: boolean; reload: () => void;
  open: (file: PrivateDocument) => void; upload?: () => void; output?: ReactNode;
}) {
  const { user } = useSession();
  const { t, language, formatDate, translateError } = useTranslation();
  const it = language === "it";
  const [selectedId, setSelectedId] = useState<number>();
  const searchRef = useRef<HTMLInputElement>(null);
  const title = t("nav.documents");
  const viewLabels = { archive: it ? "Archivio" : "Archive", customer: it ? "Documenti cliente" : "Customer Documents", images: it ? "Immagini e referti" : "Images" };
  const customerName = (file: PrivateDocument) => file.customer_id ? t("documents.customer", { id: file.customer_id }) : t("common.dash");
  const categoryName = (category: string) => category === "supplier_receipt" ? (it ? "Documento fornitore" : "Supplier receipt document") : t({
    document: "documents.categoryDocument", customer_image: "documents.categoryCustomerImage", glasses_image: "documents.categoryGlassesImage",
  }[category] ?? "documents.categoryCol");
  const rows = p.canRead ? p.data?.data ?? [] : [];
  const selected = rows.find(file => file.id === selectedId) ?? rows[0];
  const { available, canPreview } = documentAccess(selected);
  const scanText = (f: PrivateDocument) => t("status." + f.scan_status) + (f.archived_at ? " · " + t("documents.archived") : "");
  const labelForFilter = it ? "Filtri documenti" : "Document filters";
  const pageCount = p.data?.last_page ?? 1;
  const headers = [t("documents.documentListTitle"), it ? "Cliente" : "Customer", t("documents.categoryCol"), t("documents.uploadedCol"), t("documents.statusCol")];

  return <div className="crm-home crm-documents-workbench">
    <div className="crm-home-workbench">
      <aside className="crm-home-side" aria-label={title}>
        <h2 className="crm-home-band">{title}</h2>
        <nav className="crm-home-side-links crm-documents-nav" aria-label={it ? "Sezioni documenti" : "Documents views"}>
          {(["archive", ...(p.canFindCustomer ? ["customer"] : []), "images"] as DocumentsView[]).map(view =>
            <button key={view} type="button" aria-current={p.view === view ? "page" : undefined}
              onClick={() => { setSelectedId(undefined); p.setView(view); }}>{viewLabels[view]}</button>)}
        </nav>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p><p>{t(it ? "home.italian" : "home.english")}</p>
        </section>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
          <button type="button" disabled={!p.canRead} onClick={() => searchRef.current?.focus()}>{t("documents.search")}</button>
          <button type="button" disabled={!p.canRead || p.loading} onClick={p.reload}>{t("documents.refresh")}</button>
        </section>
      </aside>
      <div className="crm-home-center">
        <h1 className="crm-home-band">{title} / {viewLabels[p.view]}</h1>
        <div className="crm-home-content">
          {!p.canRead ? <p role="alert">{it ? "Non hai accesso ai documenti." : "You don’t have access to documents."}</p> : <>
            <div className="crm-documents-filters" role="group" aria-label={labelForFilter}>
              <label>{t("documents.search")}<input ref={searchRef} maxLength={150} type="search" value={p.search} onChange={e => p.setSearch(e.target.value)} /></label>
              {p.canFindCustomer && <details className="crm-documents-picker">
                <summary><span>{it ? "Cliente" : "Customer"}</span><strong>{p.filterCustomer ? t("documents.customer", { id: p.filterCustomer }) : (it ? "Tutti" : "All")}</strong></summary>
                <div><CustomerPicker id="documents-filter-customer" value={p.filterCustomer} onChange={p.setFilterCustomer} /></div>
              </details>}
              <label>{t("documents.categoryCol")}<select value={p.category} onChange={e => p.setCategory(e.target.value)}>
                {p.view !== "images" && <option value="">{t("documents.allCategories")}</option>}
                {categories.filter(c => p.view !== "images" || c !== "document").map(c => <option key={c} value={c}>{categoryName(c)}</option>)}
                {p.view === "archive" && user?.permissions.includes("financial.cost") && <option value="supplier_receipt">{categoryName("supplier_receipt")}</option>}
              </select></label>
              <label>{t("documents.statusCol")}<select value={p.scan} onChange={e => p.setScan(e.target.value)}>
                <option value="">{t("documents.allScanStates")}</option>
                {["pending", "clean", "failed", "rejected"].map(value => <option key={value} value={value}>{t("status." + value)}</option>)}
              </select></label>
            </div>
            {p.error && !p.waitingForCustomer && <p role="alert">{translateError(p.error)}</p>}
            <div className="crm-loading-slot">{p.loading && <CrmLoading label={t("documents.loading")} />}</div>
            {p.grid ? <div className="crm-documents-file-grid">
              {rows.map(f => <button key={f.id} type="button" className="text-left" onClick={() => { setSelectedId(f.id); p.open(f); }}>
                <FileCard name={f.title || f.filename} size={(f.size / 1024).toFixed(1) + " KB · " + scanText(f)} type={f.mime.startsWith("image/") ? "image" : "pdf"} />
              </button>)}
              {!p.loading && !p.error && !rows.length && <p>{p.waitingForCustomer ? t("customers.pickerChoose") : t("documents.noDocuments")}</p>}
            </div> :
              <div className="crm-documents-table" aria-busy={p.loading}>
                <table aria-label={title}>
                  <thead><tr>{headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                  <tbody>
                {p.loading && !(rows.length) && <CrmLoadingRows columns={headers.length} rows={8} />}{rows.map(f => <tr key={f.id} className={selected?.id === f.id ? "is-selected" : undefined} onClick={() => setSelectedId(f.id)}>
                    <td><button type="button" aria-pressed={selected?.id === f.id} onClick={() => setSelectedId(f.id)} onDoubleClick={() => p.open(f)}>{f.title || f.filename}</button>
                      <button className="crm-documents-row-open" type="button" aria-label={t("documents.open")} onClick={() => p.open(f)}><FolderOpen aria-hidden="true" /></button></td>
                    <td>{customerName(f)}</td><td>{categoryName(f.category)}</td><td>{formatDate(f.created_at, undefined)}</td>
                    <td data-scan={f.scan_status}>{scanText(f)}</td>
                  </tr>)}
                  {!p.loading && !p.error && !rows.length && <tr><td colSpan={5}>{p.waitingForCustomer ? t("customers.pickerChoose") : t("documents.noDocuments")}</td></tr>}
                  {(!p.loading || rows.length > 0) && Array.from({ length: Math.max(0, 8 - Math.max(rows.length, p.loading ? 0 : 1)) }, (_, i) =>
                    <tr key={`filler-${i}`} aria-hidden="true">{headers.map(label => <td key={label}>&nbsp;</td>)}</tr>)}
                  </tbody>
                </table>
              </div>}
            <div className="crm-documents-pager">
              <span>{t("common.pageOf", { page: p.page, total: pageCount })} · {p.data?.total ?? 0}</span>
              <button type="button" disabled={p.loading || p.page <= 1} onClick={() => p.setPage(p.page - 1)}>{t("documents.previousBtn")}</button>
              <button type="button" disabled={p.loading || p.page >= pageCount} onClick={() => p.setPage(p.page + 1)}>{t("documents.nextBtn")}</button>
              <button type="button" onClick={p.toggleArchived}>{p.archived ? t("documents.showCurrent") : t("documents.showArchived")}</button>
              <button type="button" onClick={p.toggleGrid}>{p.grid ? t("documents.tableView") : t("documents.gridView")}</button>
            </div>
            <section className="crm-documents-selection">
              <h2 className="crm-home-band">{it ? "Documento selezionato" : "Selected document"}</h2>
              {selected && <dl>
                <div><dt>{t("documents.documentListTitle")}</dt><dd>{selected.filename} · {(selected.size / 1024).toFixed(1)} KB</dd></div>
                <div><dt>{it ? "Collegamento" : "Linked record"}</dt><dd>{customerName(selected)}{selected.optical_record_id ? t("documents.opticalRecord", { id: selected.optical_record_id }) : ""}</dd></div>
                <div><dt>{t("documents.statusCol")}</dt><dd>{scanText(selected)}</dd></div>
              </dl>}
            </section>
            <UploadProcessingStatus />
          </>}
        </div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" disabled={!p.canRead} onClick={() => searchRef.current?.focus()}><Search aria-hidden="true" />{t("documents.search")}</button>
        {p.upload && <button type="button" onClick={p.upload}><FilePlus aria-hidden="true" />{t("documents.upload")}</button>}
        <button type="button" disabled={!selected || p.loading} onClick={() => selected && p.open(selected)}><FolderOpen aria-hidden="true" />{t("documents.open")}</button>
        {canPreview && selected ? <SessionFileLink preview fileName={selected.filename} href={`/api/v1/documents/${selected.id}/preview`} target="_blank" rel="noopener"><Eye aria-hidden="true" />{t("documents.preview")}</SessionFileLink>
          : <button type="button" disabled><Eye aria-hidden="true" />{t("documents.preview")}</button>}
        {available && selected ? <SessionFileLink fileName={selected.filename} href={`/api/v1/private-files/${selected.id}`}><Download aria-hidden="true" />{t("documents.download")}</SessionFileLink>
          : <button type="button" disabled><Download aria-hidden="true" />{t("documents.download")}</button>}
        {p.canRead && p.output}
      </aside>
    </div>
  </div>;
}
