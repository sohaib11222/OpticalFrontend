import { useId, type ReactNode } from "react";
import { CheckCircle2, FolderOpen, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { useSession } from "@/auth/session";
import type { Product } from "../../../../contracts/commerce";
import type { VistaValues } from "../../../../contracts/vista-form";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./vista-publish-desk.css";

export const publicationPanels = ["product", "attributes", "variants", "sizes", "prescription", "packs", "price", "photos", "visibility", "allocation"] as const;
export type PublicationPanel = typeof publicationPanels[number];
export const publicationFormId = "vista-approved-publication-form";
export const publishLabels = {
  en: { workspace: "Publication", connection: "Connection", product: "CRM product", attributes: "Attributes", photos: "Photos", allocation: "Allocation",
    selectedPhotos: "Eligible selected photos", price: "Price", units: "Units to allocate", summary: "Publication summary",
    stock: "Stock allocation for publication", variant: "Product / variant", location: "Stock location",
    available: "Available in CRM", state: "State", draft: "Draft", published: "Published",
    note: "Selected units are allocated to Vista Express. This is not a shared, real-time stock pool.",
    viewProduct: "Open CRM product", open: "Open", publish: "Publish", sections: "Publication sections" },
  it: { workspace: "Pubblicazione", connection: "Connessione", product: "Prodotto CRM", attributes: "Attributi", photos: "Foto", allocation: "Allocazione",
    selectedPhotos: "Foto idonee selezionate", price: "Prezzo", units: "Unità da allocare", summary: "Riepilogo pubblicazione",
    stock: "Allocazione stock per la pubblicazione", variant: "Prodotto / variante", location: "Sede",
    available: "Disponibile CRM", state: "Stato", draft: "Bozza", published: "Pubblicato",
    note: "Le unità selezionate sono allocate a Vista Express: non è uno stock unico in tempo reale.",
    viewProduct: "Apri prodotto CRM", open: "Apri", publish: "Pubblica", sections: "Sezioni pubblicazione" },
} as const;

export function VistaPublishDesk({ productId, refresh, busy, publish, children, title, sectionNav, review, validate }: {
  productId?: string | number;
  refresh: () => void;
  busy?: boolean;
  publish?: { disabled: boolean; submitting: boolean };
  children: ReactNode;
  title?: string;
  sectionNav?: ReactNode;
  review?: () => void;
  validate?: () => void;
}) {
  const { t, language } = useTranslation();
  const { user } = useSession();
  const l = publishLabels[language];
  const connection = "/integrations/vista";
  return <div className="crm-home crm-vista-publish">
    <div className="crm-home-workbench">
      <aside className="crm-home-side" aria-label={t("vista.title")}>
        <h2 className="crm-home-band">{language === "it" ? "Area prodotti" : "Products workspace"}</h2>
        {sectionNav}
        <h2 className="crm-home-band">{t("vista.title")}</h2>
        <nav className="crm-home-side-links" aria-label={t("vista.title")}>
          <Link to={connection}>{l.connection}</Link>
          <Link to={connection + "?source=products"}>{t("vista.products")}</Link>
          <Link to={connection + "?source=orders"}>{t("vista.orders")}</Link>
          <Link to={connection + "?source=customers"}>{language === "it" ? "Contatti" : "Contacts"}</Link>
          <span aria-current="page">{l.workspace}</span>
        </nav>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p><p>{t(language === "it" ? "home.italian" : "home.english")}</p>
        </section>
      </aside>
      <div className="crm-home-center">
        <h1 className="crm-home-band">{title || (t("vista.title") + " / " + l.workspace)}</h1>
        <div className="crm-home-content">{children}</div>
      </div>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        <button type="button" disabled={busy} onClick={refresh}><RefreshCw aria-hidden="true" />{t("common.refresh")}</button>
        {validate && <button type="button" disabled={busy} onClick={validate}>{language === "it" ? "Convalida campi" : "Validate fields"}</button>}
        {review && <button type="button" disabled={busy} onClick={review}>{language === "it" ? "Rivedi allocazione" : "Review Allocation"}</button>}
        {publish && <button type="submit" form={publicationFormId} disabled={publish.disabled}
          aria-label={publish.submitting ? t("vista.queueing") : t("vista.publishBtn")}>
          <CheckCircle2 aria-hidden="true" />{publish.submitting ? t("vista.queueing") : l.publish}
        </button>}
        <Link to={productId ? `/products/${productId}` : "/products"} aria-label={l.viewProduct}><FolderOpen aria-hidden="true" />{l.open}</Link>
      </aside>
    </div>
  </div>;
}

export function VistaPublishSummary({ values, product, quantity, category }: {
  values: VistaValues; product: Product; quantity: number; category?: string;
}) {
  const { t, language } = useTranslation();
  const l = publishLabels[language];
  const heading = useId();
  const ids = new Set((Array.isArray(values.gallery_image_ids) ? values.gallery_image_ids : []).map(String));
  const photos = product.images?.filter(i => i.scan_status === "clean" && !i.archived_at && ids.has(String(i.id))).length ?? 0;
  const value = typeof values.price === "number" || typeof values.price === "string" ? String(values.price) : "";
  return <section className="crm-vista-summary" aria-labelledby={heading}>
    <h2 className="crm-home-band" id={heading}>{l.summary}</h2>
    <dl>{[
      [t("vista.categoryLabel"), category || t("common.dash")],
      [l.selectedPhotos, photos],
      [l.price, value ? `${product.currency} ${value}` : t("common.dash")],
      [l.units, quantity],
      [l.available, product.balance.available],
      [language === "it" ? "Residuo previsto" : "Remaining preview", product.balance.available - quantity],
    ].map(([key, display]) => <div key={key}><dt>{key}</dt><dd>{display}</dd></div>)}</dl>
    <p>{l.note}</p>
  </section>;
}

export function VistaAllocationTable({ product, hasListing, children }: { product: Product; hasListing: boolean; children: ReactNode }) {
  const { t, language } = useTranslation();
  const l = publishLabels[language];
  const headers = [l.variant, l.location, l.available, l.units, l.state];
  return <section className="crm-vista-stock">
    <h2 className="crm-home-band">{l.stock}</h2>
    <div>
      <table aria-label={l.stock}>
        <thead><tr>{headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          <tr className="is-selected"><th scope="row">{product.sku || product.name}</th>
            <td>{product.balance.location?.name || t("common.dash")}</td><td>{product.balance.available}</td>
            <td>{children}</td><td>{hasListing ? l.published : l.draft}</td></tr>
          {Array.from({length:7}, (_, index) => <tr key={index} aria-hidden="true">{headers.map(label => <td key={label}>&nbsp;</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}
