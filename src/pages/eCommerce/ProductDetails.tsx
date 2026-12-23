import { CrmLoading } from "@/components/ui/crm-loading";
import { SessionImage } from "@/components/SessionMedia";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import VistaPublish from "@/pages/integrations/VistaPublish";
import { useEffect, useState, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Barcode, Search, Printer, Plus } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Choice, ProductPhoto } from "./catalog-shared";
import ProductStock from "./ProductStock";
import { money } from "../../../../contracts/commerce";
import WarehouseBarcodeLookup from "./WarehouseBarcodeLookup";
import { WarehouseRecordFields, WarehouseRecordTabs, WarehouseRecordExtra, type WarehouseRecordTab } from "./WarehouseProductRecord";
import { WarehouseLinks } from "./WarehouseLinks";
import "./warehouse-product-record.css";
import { readWarehouseCategory, warehouseCategoryLabel, warehouseFieldLabel, warehouseFields, warehouseProductUrl, type WarehouseProduct } from "./warehouse-product";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./product-detail-workbench.css";

export default function ProductDetails() {
  const { t, translateError, language } = useTranslation();
  const photoInput = useRef<HTMLInputElement>(null);
  const { id } = useParams();
  const [params,setParams]=useSearchParams();
  const warehouseMode=params.get("warehouse")==="1";
  const [lookup,setLookup]=useState(false);
  const [recordRevision,setRecordRevision]=useState(0);
  const requestedTab=params.get("tab") as WarehouseRecordTab|null;
  const r = useApiResource<{ data: WarehouseProduct }>("/products/" + id);
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [target, setTarget] = useState("active");
  const [uploads, setUploads] = useState<
    Array<{
      id: string;
      name: string;
      state: "uploading" | "ready" | "failed";
      message?: string;
    }>
  >([]);
  const p = r.data?.data;
  const pending = p?.images?.some(
    (i) => i.scan_status === "pending" && !i.archived_at,
  );
  useEffect(() => {
    if (!pending) return;
    const t = window.setInterval(r.reload, 3000);
    return () => clearInterval(t);
  }, [pending, r.reload]);
  const mutate = async (path: string, body?: object) => {
    setBusy(true);
    setActionError("");
    try {
      await api.request(path, { method: "PATCH", body: JSON.stringify(body) });
      await r.reload();
      toast.success(t("products.actionSucceeded"));
    } catch (e) {
      const message =
        e instanceof Error
          ? translateError(e.message)
          : t("products.actionFailed");
      setActionError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };
  const uploadPhotographs = async (files: FileList | null) => {
    const selected = Array.from(files ?? []);
    if (!selected.length) return;

    const records = selected.map((item) => ({
      id: crypto.randomUUID(),
      name: item.name,
      state: "uploading" as const,
    }));
    setUploads((current) => [...current, ...records]);
    setBusy(true);

    const results = await Promise.all(
      selected.map(async (item, index) => {
        const record = records[index];
        const body = new FormData();
        body.append("file", item);
        body.append("upload_key", crypto.randomUUID());
        try {
          const result = await api.request<{ data: { scan_status: string } }>(
            "/products/" + p!.id + "/images",
            { method: "POST", body },
          );
          setUploads((current) =>
            current.map((entry) =>
              entry.id === record.id
                ? { ...entry, state: "ready", message: result.data.scan_status }
                : entry,
            ),
          );
          return true;
        } catch (cause) {
          const message =
            cause instanceof Error
              ? translateError(cause.message)
              : t("products.uploadFailed");
          setUploads((current) =>
            current.map((entry) =>
              entry.id === record.id
                ? { ...entry, state: "failed", message }
                : entry,
            ),
          );
          return false;
        }
      }),
    );

    if (photoInput.current) photoInput.current.value = "";
    setBusy(false);
    void r.reload();
    const complete = results.filter(Boolean).length;
    if (complete) {
      toast.success(
        complete === 1
          ? t("products.photoUploadedReady")
          : t("products.photosUploadedReady", { count: complete }),
      );
    }
    if (complete !== selected.length) {
      toast.error(t("products.somePhotosFailed"));
    }
  };
  if (!p)
    return (
      <div className="space-y-3">
        {r.error ? (
          <p role="alert">{translateError(r.error)}</p>
        ) : (
          <CrmLoading label={t("products.loadingProduct")} variant="page" />
        )}
        <Button variant="outline" onClick={r.reload}>
          {t("common.retry")}
        </Button>
      </div>
    );
  const write = user?.permissions.includes("products.write");
  const canEdit = write && user?.permissions.includes("products.edit");
  const canArchive = write && user?.permissions.includes("products.archive");
  const it = language === "it";
  const local = (en: string, italian: string) => it ? italian : en;
  const canCost = user?.permissions.includes("financial.cost");
  const canMargin = canCost && user?.permissions.includes("financial.margin");
  const canPrint = user?.permissions.includes("products.print") || user?.permissions.includes("stock.print");
  const warehouseCategory = readWarehouseCategory(p.warehouse_category);
  const optionalMoney = (value: number | null | undefined) => value == null ? null : money({ ...p, price_minor: value });
  const commercial = [
    [local("Retail price", "Prezzo al dettaglio"), money(p)],
    [local("Sale price", "Prezzo promozionale"), optionalMoney(p.sale_price_minor)],
    [local("VAT rate", "Aliquota IVA"), p.vat_rate == null ? null : p.vat_rate + "%"],
    ...(canCost ? [
      [local("Purchase cost", "Costo di acquisto"), optionalMoney(p.cost_minor)],
      [local("Supplier list price", "Prezzo di listino fornitore"), optionalMoney(p.supplier_list_price_minor)],
      [local("Average purchase cost", "Costo medio di acquisto"), optionalMoney(p.average_cost_minor)],
      [local("Minimum selling price", "Prezzo minimo di vendita"), optionalMoney(p.minimum_selling_price_minor)],
    ] : []),
    ...(canMargin ? [
      [local("Markup", "Ricarico"), p.markup_percent == null ? null : p.markup_percent + "%"],
      [local("Profit margin", "Margine"), p.profit_margin_percent == null ? null : p.profit_margin_percent + "%"],
    ] : []),
  ];
  const canStock = user?.permissions.includes("stock.read");
  const canVista = user?.permissions.includes("integrations.read");
  const suppliers=user?.permissions.includes("suppliers.read")===true;
  const procure=user?.permissions.includes("procurement.read")===true;
  const permittedTabs:WarehouseRecordTab[]=["images","summary","variants","warranty",...(canStock?["stock","lots","locations","reservations"] as WarehouseRecordTab[]:[]),...(suppliers?["supplier"] as WarehouseRecordTab[]:[]),...(procure?["orders"] as WarehouseRecordTab[]:[]),...(canVista?["vista"] as WarehouseRecordTab[]:[]),...(canArchive?["status"] as WarehouseRecordTab[]:[])];
  const tab:WarehouseRecordTab=requestedTab&&permittedTabs.includes(requestedTab)?requestedTab:"images";
  const setTab=(v:WarehouseRecordTab)=>setParams({warehouse:"1",tab:v},{replace:true});
  const jump = (section: string) => {
    if(warehouseMode){setTab(section as WarehouseRecordTab);return;}
    const node = document.getElementById("product-detail-" + section);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "start" });
  };
  return (
    <div className={"crm-home crm-product-detail"+(warehouseMode?" crm-warehouse-product-record":"")}>
      <div className="crm-home-workbench">
        <aside className="crm-home-side" aria-label={warehouseMode?t("nav.inventory"):t("nav.products")}>
          {warehouseMode?<><h2 className="crm-home-band">{local("Warehouse","Magazzino")}</h2><WarehouseLinks workspace="stock"/><section className="crm-home-side-box"><h3 className="crm-home-band">{local("Selected item","Articolo selezionato")}</h3><p>{p.name}</p><p>{p.sku}</p><p>{warehouseCategory?warehouseCategoryLabel(warehouseCategory,language):p.category.name}</p></section><section className="crm-home-side-box"><h3 className="crm-home-band">{local("Quick actions","Azioni rapide")}</h3><Link to="/inventory">{local("Stock balances","Giacenze")}</Link>{canStock&&<Link to={"/warehouse/movements?product_id="+p.id}>{local("Movement history","Storico movimenti")}</Link>}{canPrint&&(p.barcode||p.internal_barcode)&&<Link to={"/inventory/labels?product="+p.id}>{local("Barcode manager","Gestione barcode")}</Link>}</section><section className="crm-home-side-box"><h3 className="crm-home-band">{local("Shop","Negozio")}</h3><p>{user?.shop?.name??t("common.dash")}</p></section></>:<>
          <h2 className="crm-home-band">{it ? "Area prodotti" : "Products workspace"}</h2>
          <nav className="crm-home-side-links" aria-label={it ? "Sezioni prodotto" : "Product sections"}>
            <Link to={warehouseProductUrl("/products", warehouseCategory)}>{t("nav.products")}</Link>
            {canPrint && (p.barcode || p.internal_barcode) && <Link to={"/inventory/labels?product=" + p.id}>
              {local("Print barcode labels", "Stampa etichette barcode")}
            </Link>}
            <button type="button" onClick={() => jump("summary")}>{it ? "Riepilogo" : "Summary"}</button>
            <button type="button" onClick={() => jump("images")}>{t("products.photographs")}</button>
            <button type="button" onClick={() => jump("variants")}>{it ? "Varianti" : "Variants"}</button>
            {canStock && <button type="button" onClick={() => jump("stock")}>{it ? "Scorte" : "Stock"}</button>}
            {canVista && <button type="button" onClick={() => jump("vista")}>{it ? "Pubblicazione Vista" : "Vista publication"}</button>}
          </nav>
          </>}
        </aside>
        <div className="crm-home-center">
          <h1 className="crm-home-band">{warehouseMode?local("Warehouse / Product record","Magazzino / Scheda articolo"):it ? "Dettaglio prodotto" : "Product detail"}</h1>
          <div className="crm-home-content">
            {!warehouseMode&&<><div className="crm-detail-identity">
              <strong>{p.sku}</strong> <strong>{p.name}</strong>
              <span>{t("status." + p.status)}</span>
              <span>{money(p)}</span>
              <span>{t("products.availableLabel")}: {p.balance.available}</span>
            </div>
            <p className="crm-detail-subline">{[p.brand, p.model, p.color].filter(Boolean).join(" · ")}</p></>}
            {warehouseMode&&<>
              <WarehouseRecordFields product={p} refreshToken={recordRevision}/>
              <div className="warehouse-record-mode-tabs"><button type="button" aria-pressed={tab!=="warranty"} onClick={()=>{if(tab==="warranty")setTab("images")}}>{local("Stock","Magazzino")}</button><button type="button" aria-pressed={tab==="warranty"} onClick={()=>setTab("warranty")}>{local("Warranty","Garanzia")}</button></div>
              {tab!=="warranty"&&<WarehouseRecordTabs tab={tab} onChange={setTab} stock={!!canStock} vista={!!canVista} archive={!!canArchive} suppliers={suppliers} procure={procure}/>}
              <WarehouseRecordExtra tab={tab} product={p}/>
            </>}
      {r.error && (
        <p role="alert" className="text-destructive">
          {translateError(r.error)}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-destructive">
          {actionError}
        </p>
      )}
          <section id="product-detail-summary" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="summary"}>
          <Card>
            <CardHeader>
              <CardTitle>{t("products.productInformation")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-5 items-center">
                <ProductPhoto product={p} />
                <div>
                  <p>{warehouseCategory ? warehouseCategoryLabel(warehouseCategory, language) : p.category.name}</p>
                  <p className="font-semibold">{money(p)}</p>
                  <Badge variant="outline">{t("status." + p.status)}</Badge>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words">
                {p.description || t("products.noDescription")}
              </p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  [local("Barcode (EAN / GTIN)", "Codice a barre (EAN / GTIN)"), p.barcode],
                  [local("Internal product code", "Codice articolo interno"), p.internal_code],
                  [local("Generated internal barcode", "Codice a barre interno generato"), p.internal_barcode],
                  [local("Collection / product line", "Collezione / linea"), p.product_line],
                  [local("Material", "Materiale"), p.material],
                  [local("Maximum stock level", "Scorta massima"), p.max_stock_threshold],
                  [local("Default supplier", "Fornitore predefinito"), p.supplier ? `${p.supplier.name} (${p.supplier.code})` : null],
                  [local("Warranty (months)", "Garanzia (mesi)"), p.warranty_months],
                  [local("Tags", "Etichette"), p.tags?.join(", ")],
                ].filter(([, value]) => value != null && value !== "").map(([label, value]) => (
                  <div key={label as string} className="rounded-md bg-muted/40 p-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {warehouseCategory && <div className="rounded-md border p-4">
                <p className="mb-2 font-medium">{warehouseCategoryLabel(warehouseCategory, language)}</p>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  {warehouseFields(warehouseCategory).map(key => {
                    const value = p.warehouse_attributes?.[key];
                    return value ? <div key={key}><dt className="text-muted-foreground">{warehouseFieldLabel(key, language)}</dt><dd className="break-words">{value}</dd></div> : null;
                  })}
                </dl>
              </div>}
              <div className="rounded-md border p-4">
                <p className="mb-2 font-medium">{t("products.pricing")}</p>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  {commercial.filter(([, value]) => value != null).map(([label, value]) =>
                    <div key={label}><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </div>
              {p.optical_attributes && Object.keys(p.optical_attributes).length > 0 && (
                <div className="rounded-md border p-4">
                  <p className="mb-2 font-medium">{local("Additional optical attributes", "Attributi ottici aggiuntivi")}</p>
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    {Object.entries(p.optical_attributes).map(([key, value]) => <div key={key}><dt className="text-muted-foreground">{key}</dt><dd>{value}</dd></div>)}
                  </dl>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                {[
                  [t("products.onHand"), p.balance.on_hand],
                  [t("products.reserved"), p.balance.reserved],
                  [t("products.availableLabel"), p.balance.available],
                ].map(([label, v]) => (
                  <div className="rounded-md border p-4" key={label}>
                    <p className="text-muted-foreground">{label}</p>
                    <p className="text-xl font-semibold">{v}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm">
                {t("products.lowStockThresholdValue", {
                  value: p.low_stock_threshold,
                })}
              </p>
              {user?.permissions.includes("financial.cost") && p.cost_minor !== undefined && <p className="text-sm text-muted-foreground">
                {t("products.purchaseCost")}: {p.currency} {((p.cost_minor ?? 0) / 10 ** p.price_decimals).toFixed(p.price_decimals)} · {t("products.averageCost")}: {p.currency} {((p.average_cost_minor ?? 0) / 10 ** p.price_decimals).toFixed(p.price_decimals)}
              </p>}
            </CardContent>
          </Card>
          </section>
          <section id="product-detail-images" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="images"}>
          {warehouseMode&&<div className="warehouse-record-notes"><h3 className="crm-home-band">{local("Notes","Note")}</h3><p>{p.warehouse_attributes?.notes||p.description||t("common.dash")}</p><h3 className="crm-home-band">{local("Tags / attributes","Tag / attributi")}</h3><p>{p.tags?.join(", ")||t("common.dash")}</p></div>}
          <Card>
            <CardHeader>
              <CardTitle>{t("products.photographs")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {canEdit && p.status !== "archived" && (
                <div className="warehouse-record-photo-upload space-y-3 rounded-md border border-dashed p-5">
                  <Label htmlFor="product-photo">
                    {t("products.uploadPhotograph")}
                  </Label>
                  <Input
                    ref={photoInput}
                    id="product-photo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    disabled={busy}
                    onChange={(e) => void uploadPhotographs(e.target.files)}
                  />
                  <p className="text-sm text-muted-foreground">
                    {t("products.photoGuidanceAuto")}
                  </p>
                  {uploads.length > 0 && (
                    <ul className="space-y-2 rounded-md bg-muted/40 p-3 text-sm" aria-live="polite">
                      {uploads.slice(-12).map((upload) => (
                        <li className="flex items-center justify-between gap-3" key={upload.id}>
                          <span className="truncate">{upload.name}</span>
                          <span
                            className={
                              upload.state === "failed"
                                ? "text-destructive"
                                : upload.state === "ready"
                                  ? "text-emerald-700"
                                  : "text-muted-foreground"
                            }
                          >
                            {upload.state === "uploading"
                              ? t("products.uploadingAndScanning")
                              : upload.state === "ready"
                                ? t("products.uploadReady")
                                : upload.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {warehouseMode&&!p.images?.some(i=>!i.archived_at)&&<div className="warehouse-record-empty-image">{local("Product image","Immagine articolo")}<small>{local("No image recorded","Nessuna immagine registrata")}</small></div>}
              <div className="grid gap-4 sm:grid-cols-2">
                {p.images
                  ?.filter((i) => !i.archived_at)
                  .map((i) => (
                    <div key={i.id} className="space-y-3 rounded-md border p-4">
                      {i.scan_status === "clean" ? (
                        <SessionImage
                          className="h-36 w-full object-contain"
                          src={"/api/v1/catalog-images/" + i.id}
                          alt={i.filename}
                        />
                      ) : (
                        <div className="h-24 flex items-center justify-center bg-muted/40">
                          {t("products.photoStatus", {
                            status: t("status." + i.scan_status),
                          })}
                        </div>
                      )}
                      <p className="truncate" title={i.filename}>
                        {i.filename}
                      </p>
                      <Badge variant="outline">
                        {i.id === p.primary_image_id
                          ? t("products.primaryPhoto")
                          : t("status." + i.scan_status)}
                      </Badge>
                      {i.scan_status === "clean" && i.id === p.front_image_id && <Badge variant="outline">{local("Front photo", "Foto frontale")}</Badge>}
                      {i.scan_status === "clean" && i.id === p.side_image_id && <Badge variant="outline">{local("Side photo", "Foto laterale")}</Badge>}
                      {i.scan_status === "failed" && (
                        <p className="text-sm">
                          {t("products.processingUnavailable")}
                        </p>
                      )}
                      {(canEdit || canArchive) && (
                        <div className="flex flex-wrap gap-2">
                          {canEdit &&
                            i.scan_status === "clean" &&
                            i.id !== p.primary_image_id && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  void mutate("/catalog-images/" + i.id, {
                                    action: "primary",
                                    version: p.version,
                                  })
                                }
                              >
                                {t("products.makePrimary")}
                              </Button>
                            )}
                          {canEdit &&
                            ["pending", "failed"].includes(i.scan_status) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await api.post(
                                      "/catalog-images/" + i.id + "/retry",
                                    );
                                    await r.reload();
                                    toast.success(
                                      t("products.photoRetrySucceeded"),
                                    );
                                  } catch (e) {
                                    toast.error(
                                      e instanceof Error
                                        ? translateError(e.message)
                                        : t("products.retryFailed"),
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                              >
                                {t("products.retryProcessing")}
                              </Button>
                            )}
                          {canArchive && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                void mutate("/catalog-images/" + i.id, {
                                  action: "archive",
                                  version: p.version,
                                })
                              }
                            >
                              {t("products.archivePhoto")}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
          </section>
          <section id="product-detail-variants" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="variants"} aria-label={it ? "Varianti" : "Variants"}>
            <OperationsWorkspace module="variations" product={p} />
          </section>
          {canStock && <section id="product-detail-stock" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="stock"} aria-label={it ? "Scorte" : "Stock"}>
            <ProductStock product={p} changed={()=>{r.reload();setRecordRevision(n=>n+1);}} />
          </section>}
          {canVista && <section id="product-detail-vista" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="vista"} aria-label="Vista Express">
            <VistaPublish product={p} refresh={r.reload} />
          </section>}
          <section id="product-detail-status" className="crm-detail-section" tabIndex={-1} hidden={warehouseMode&&tab!=="status"}>
          <Card>
            <CardHeader>
              <CardTitle>{t("products.statusTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p>
                {t("products.currentStatus")}{" "}
                <strong>{t("status." + p.status)}</strong>
              </p>
              {canArchive && (
                <>
                  <Choice
                    label={t("products.changeStatus")}
                    value={target}
                    options={[
                      ["active", t("status.active")],
                      ["draft", t("status.draft")],
                      ["archived", t("status.archived")],
                    ]}
                    onChange={setTarget}
                  />
                  <p className="text-sm text-muted-foreground">
                    {t("products.activeNeedsDescriptionPhoto")}
                  </p>
                  <Button
                    disabled={busy || target === p.status}
                    onClick={() =>
                      void mutate("/products/" + p.id + "/status", {
                        status: target,
                        version: p.version,
                      })
                    }
                  >
                    {t("products.applyStatus")}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
          </section>
          </div>
        </div>
        <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
          <h2 className="crm-home-band">{t("desktop.actions")}</h2>
          {warehouseMode&&<>
            <Link to="/inventory"><Search aria-hidden="true"/>{local("Search","Ricerca")}</Link>
            <button type="button" onClick={()=>setLookup(true)}><Barcode aria-hidden="true"/>{local("Barcode","Codice a barre")}</button>
            {write&&user?.permissions.includes("products.create")&&<Link to={"/products/new?warehouse=1"+(warehouseCategory?"&warehouse_category="+warehouseCategory:"")}><Plus aria-hidden="true"/>{local("New","Nuovo")}</Link>}
            {canPrint&&(p.barcode||p.internal_barcode)&&<Link to={"/inventory/labels?product="+p.id}><Printer aria-hidden="true"/>{local("Print labels","Stampa etichette")}</Link>}
            <Link to={"/products/"+p.id}>{local("Full product workspace","Area prodotti completa")}</Link>
          </>}
          {canEdit && p.status !== "archived" && <Link to={"/products/" + p.id + "/edit"+(warehouseMode?"?warehouse=1":"")}>{t("products.editProduct")}</Link>}
          {canStock && <button type="button" onClick={() => jump("stock")}>{it ? "Movimenti di magazzino" : "Stock movements"}</button>}
          {canArchive && <button type="button" onClick={() => jump("status")}>{t("products.changeStatus")}</button>}
          {canVista && <button type="button" onClick={() => jump("vista")}>{it ? "Pubblicazione Vista" : "Vista publication"}</button>}
          <button type="button" disabled={busy || r.loading} onClick={()=>{r.reload();setRecordRevision(n=>n+1);}}>{t("products.refreshProduct")}</button>
          {warehouseMode&&<Link to="/inventory">{local("Close","Chiudi")}</Link>}
        </aside>
      </div>
      {warehouseMode&&<WarehouseBarcodeLookup open={lookup} onClose={()=>setLookup(false)}/>}
    </div>
  );
}
