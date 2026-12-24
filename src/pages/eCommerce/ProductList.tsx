import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import type { VistaStatus } from "../../../../contracts/vista";
import SourceLinks from "@/pages/integrations/SourceLinks";
import { useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Minus, Plus, Search, Grid2X2, List, RefreshCw } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CsvDateRangeDialog } from "@/components/crm-csv-export";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { CategoryPicker, Choice, Paging, ProductPhoto } from "./catalog-shared";
import { money, type Category, type Product } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import { readProductFilters, productGridUrl, updateProductFilter, currentProductFilterQuery, type PendingProductFilters } from "./product-list-filters";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./product-catalog-desktop.css";
import { WarehouseLinks } from "./WarehouseLinks";
import { readWarehouseCategory, warehouseCategoryLabel, warehouseProductUrl, type WarehouseProduct } from "./warehouse-product";

function productStock(product: Product) {
  const balances = product.balances?.length ? product.balances : product.balance ? [product.balance] : [];
  return {
    onHand: balances.reduce((total, balance) => total + balance.on_hand, 0),
    reserved: balances.reduce((total, balance) => total + balance.reserved, 0),
    available: balances.reduce((total, balance) => total + balance.available, 0),
    locations: balances.map((balance) => balance.location?.name || balance.location?.code).filter(Boolean).join(", "),
  };
}

const inputDateToday = () => new Date().toISOString().slice(0, 10);

export default function ProductList({ grid = false }: { grid?: boolean }) {
  const { t, translateError, language } = useTranslation();
  const { user } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { search, status, stock, sort, category, page } = readProductFilters(params);
  const warehouseCategory = readWarehouseCategory(params.get("warehouse_category"));
  const local = (en: string, it: string) => language === "it" ? it : en;
  const pendingFilters = useRef<PendingProductFilters | null>(null);
  const latestFilterQuery = () => {
    // The address bar can already reflect a new query while React Router is
    // still rendering its older location. Read the live browser query and
    // retain the last requested query when navigation has not yet committed.
    // Path/query/history-key changes also invalidate the pending base on back,
    // forward, a category link, or another non-filter navigation.
    return currentProductFilterQuery(window.location.pathname, window.location.search, window.history.state?.key ?? "", pendingFilters.current);
  };
  const setFilter = (key: string, value: string | number | null, resetPage = true) => {
    const { browserLocation, query } = latestFilterQuery();
    const next = updateProductFilter(query, key, value, resetPage);
    pendingFilters.current = { browserLocation, query: next };
    setParams(next, { replace: true });
  };
  const switchGrid = (event: MouseEvent<HTMLAnchorElement>, nextGrid: boolean) => {
    // Preserve normal Link behavior, including open-in-new-tab gestures.
    // A regular click immediately after a filter must use the newest query.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = productGridUrl(nextGrid, latestFilterQuery().query);
    if (target !== productGridUrl(nextGrid, params)) {
      event.preventDefault();
      navigate(target);
    }
  };
  const [checkingCategories, setCheckingCategories] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportFrom, setExportFrom] = useState(inputDateToday);
  const [exportTo, setExportTo] = useState(inputDateToday);
  const [adjustingProduct, setAdjustingProduct] = useState<number | null>(null);
  const q = new URLSearchParams({ search, sort, page: String(page) });
  if (status !== "all") q.set("status", status);
  if (stock !== "all") q.set("stock", stock);
  if (category) q.set("category_id", String(category));
  if (warehouseCategory) q.set("warehouse_category", warehouseCategory);
  const r = useApiResource<Page<WarehouseProduct>>("/products?" + q);
  const vista = useApiResource<VistaStatus>(
    user?.permissions.includes("integrations.read")
      ? "/integrations/vista"
      : "/auth/vista/config",
  );
  const canPublish =
    user?.permissions.includes("integrations.publish") &&
    vista.data?.data.connection &&
    vista.data.data.connection.status !== "disconnected";
  const canExport = !!user?.permissions.includes("products.export");
  const canQuickStock = !!user?.permissions.includes("stock.write");
  const beginProduct = async () => {
    setCheckingCategories(true);
    try {
      const categories = await api.request<Page<Category>>(
        "/product-categories?status=active&page=1",
      );
      if (!categories.data.length) {
        navigate("/product-categories?notice=category-required");
        return;
      }
      navigate(warehouseProductUrl("/products/new", warehouseCategory));
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? translateError(cause.message)
          : t("products.categoryCheckFailed"),
      );
    } finally {
      setCheckingCategories(false);
    }
  };
  const exportProducts = async () => {
    if (!canExport || exporting) return;
    if (!exportFrom || !exportTo || exportFrom > exportTo) {
      setExportError(t("products.exportDateInvalid"));
      return;
    }
    setExporting(true);
    setExportError("");
    try {
      const result = await api.request<{ filename: string; csv: string }>(
        "/record-output/products?" + new URLSearchParams({ purpose: "export", from: exportFrom, to: exportTo }),
      );
      const url = URL.createObjectURL(new Blob([result.csv], { type: "text/csv;charset=utf-8" }));
      const download = document.createElement("a");
      download.href = url;
      download.download = result.filename;
      download.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportOpen(false);
    } catch (cause) {
      setExportError(cause instanceof Error ? translateError(cause.message) : t("products.exportFailed"));
    } finally {
      setExporting(false);
    }
  };
  const adjustStock = async (product: Product, quantity: 1 | -1) => {
    if (!product.balance) return;
    setAdjustingProduct(product.id);
    try {
      await api.post("/products/" + product.id + "/movements", {
        kind: "adjustment",
        quantity,
        reason: t("products.quickStockReason", { quantity }),
        location_id: product.balance.location_id,
        version: product.balance.version,
        creation_key: crypto.randomUUID(),
      });
      toast.success(t("products.quickStockUpdated"));
      r.reload();
    } catch (cause) {
      toast.error(cause instanceof Error ? translateError(cause.message) : t("products.unableToRecordMovement"));
    } finally {
      setAdjustingProduct(null);
    }
  };
  return (
    <div className="crm-home crm-product-list">
      <div className="crm-home-workbench">
        <aside className="crm-home-side crm-product-list-side">
          <h2 className="crm-home-band">{local("Products workspace", "Area prodotti")}</h2>
          <WarehouseLinks workspace="products" />
        </aside>
        <section className="crm-home-center" aria-labelledby="products-workbench-title">
          <h1 className="crm-home-band" id="products-workbench-title">{warehouseCategory ? warehouseCategoryLabel(warehouseCategory, language) : t("nav.products")}</h1>
          <div className="crm-home-content crm-product-list-content">
            <div className="crm-product-list-subtitle">
              <p>{t("products.pageSubtitle")}</p>
              <SourceLinks kind="products" />
            </div>
            <div className="crm-product-list-filters" role="group" aria-label={local("Product filters", "Filtri prodotti")}>
              <div className="crm-product-list-filter-controls">
                <div className="crm-product-list-search">
                  <Label htmlFor="product-search">{t("products.searchProducts")}</Label>
                  <div><Search aria-hidden="true"/><Input id="product-search"
                    maxLength={150} placeholder={t("products.searchPlaceholder")} value={search}
                    onChange={e => setFilter("search", e.target.value)} /></div>
                </div>
                <Choice label={t("products.sortLabel")} value={sort} options={[
                  ["name", t("products.sortName")], ["newest", t("products.sortNewest")],
                  ["price_asc", t("products.sortPriceAsc")], ["price_desc", t("products.sortPriceDesc")],
                ]} onChange={v => setFilter("sort", v)} />
                <Choice label={t("products.statusFilterLabel")} value={status} options={[
                  ["all", t("products.allStatuses")], ["active", t("status.active")], ["draft", t("status.draft")], ["archived", t("status.archived")],
                ]} onChange={v => setFilter("status", v)} />
                <Choice label={t("products.stockFilterLabel")} value={stock} options={[
                  ["all", t("products.allStock")], ["available", t("products.available")], ["low", t("products.lowStock")], ["out", t("products.outOfStock")],
                ]} onChange={v => setFilter("stock", v)} />
              </div>
              <div className="crm-product-list-category-filter">
                <CategoryPicker all value={category} onChange={v => setFilter("category", v)} />
              </div>
            </div>
            {!user?.shop?.currency && <p className="crm-product-list-warning">
              {t("products.currencyWarningStart")}{" "}<Link className="underline" to="/shop/settings">{t("nav.shopSettings")}</Link>{" "}
              {t("products.currencyWarningEnd")}
            </p>}
            <section className="crm-product-list-panel" aria-label={t("products.catalogTitle")}>
              <h2 className="crm-home-band">{t("products.catalogTitle")}</h2>
              <div className="crm-product-list-panel-content">
          {r.error && (
            <p role="alert" className="text-destructive">
              {translateError(r.error)}
            </p>
          )}
          <div className="crm-loading-slot">{r.loading && <CrmLoading label={t("products.loadingProducts")} />}</div>
          {grid ? (
            <div className="crm-product-list-grid" aria-busy={r.loading}>
              {r.data?.data.map((p) => (
                <Card key={p.id}>
                  <CardContent className="crm-product-list-tile">
                    <ProductPhoto product={p} large />
                    <div className="flex justify-between">
                      <Badge variant="outline">
                        {t("status." + p.status)}
                      </Badge>
                      <span>{money(p)}</span>
                    </div>
                    <Link
                      className="font-semibold underline"
                      to={"/products/" + p.id}
                    >
                      {p.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {p.brand} · {p.model} · {p.color}
                            {p.parent_product_id && <> · {t("ops.variant.variation")} · {Object.values(p.variation_attributes ?? {}).join(" / ")}</>}
                    </p>
                    <p>
                      {p.sku} · {p.category.name}
                    </p>
                    <p>
                      {t("products.availableReserved", {
                        available: p.balance.available,
                        reserved: p.balance.reserved,
                      })}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="crm-product-list-table" role="region" aria-label={t("products.catalogTitle")} tabIndex={0}>
            <Table aria-label={t("products.catalogTitle")} aria-busy={r.loading}>
              <TableHeader>
                <TableRow>
                  {[
                    t("products.colProduct"),
                    t("products.colSku"),
                    ...(warehouseCategory ? [local("Model / variant", "Modello / variante")] : []),
                    t("products.colCategory"),
                    t("products.locations"),
                    t("products.onHand"),
                    t("products.reserved"),
                    t("products.availableLabel"),
                    t("products.threshold"),
                    t("products.colPrice"),
                    t("common.status"),
                    t("products.quickStock"),
                    t("common.actions"),
                  ].map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.loading && !(r.data?.data.length) && <CrmLoadingRows columns={warehouseCategory ? 13 : 12} rows={6} />}
                {r.data?.data.map((p) => {
                  const stockTotals = productStock(p);
                  const adjusting = adjustingProduct === p.id;
                  const specs = p.warehouse_attributes;
                  const size = [specs?.frame_size, specs?.bridge_size, specs?.temple_length].filter(Boolean).join("-");
                  const variant = [p.color, specs?.colour_code, size, specs?.sphere, specs?.base_curve].filter(Boolean).join(" / ");
                  return <TableRow key={p.id}>
                    <TableCell><Link className="font-medium underline" to={"/products/" + p.id}>{p.name}</Link>{p.brand && <small>{p.brand}</small>}</TableCell>
                    <TableCell className="whitespace-nowrap">{p.sku}</TableCell>
                    {warehouseCategory && <TableCell className="whitespace-nowrap">
                      {p.model}{variant && <small>{variant}</small>}
                    </TableCell>}
                    <TableCell>{p.warehouse_category ? warehouseCategoryLabel(p.warehouse_category, language) : p.category.name}</TableCell>
                    <TableCell className="max-w-44 truncate" title={stockTotals.locations}>{stockTotals.locations || "—"}</TableCell>
                    <TableCell>{stockTotals.onHand}</TableCell>
                    <TableCell>{stockTotals.reserved}</TableCell>
                    <TableCell>{stockTotals.available}</TableCell>
                    <TableCell>{p.low_stock_threshold}</TableCell>
                    <TableCell className="whitespace-nowrap">{money(p)}</TableCell>
                    <TableCell className="space-y-1 crm-product-list-status"><Badge variant="outline">{t("status." + p.status)}</Badge>{stockTotals.available <= p.low_stock_threshold && <Badge variant="outline" className="block w-fit">{t("products.lowStock")}</Badge>}</TableCell>
                    <TableCell><div className="flex gap-1"><Button type="button" variant="outline" size="sm" className="px-2" aria-label={t("products.quickStockMinus")} title={t("products.quickStockMinus")} disabled={!canQuickStock || adjusting || p.balance.available <= 0} onClick={() => void adjustStock(p, -1)}><Minus className="size-3.5" /></Button><Button type="button" variant="outline" size="sm" className="px-2" aria-label={t("products.quickStockPlus")} title={t("products.quickStockPlus")} disabled={!canQuickStock || adjusting} onClick={() => void adjustStock(p, 1)}><Plus className="size-3.5" /></Button></div></TableCell>
                    <TableCell><div className="flex flex-wrap gap-1"><Button asChild variant="outline" size="sm"><Link to={"/products/" + p.id}>{t("products.details")}</Link></Button>{canPublish && <Button asChild variant="outline" size="sm"><Link to={"/products/" + p.id + "#vista-publication"}>{t("products.uploadToVista")}</Link></Button>}</div></TableCell>
                  </TableRow>;
                })}
              </TableBody>
            </Table>
            </div>
          )}
          {!r.loading && r.data?.data.length === 0 && (
            <p className="py-6 text-center text-muted-foreground">
              {t("products.noMatchingProducts")}
            </p>
          )}
              <div className="crm-product-list-pager"><Paging data={r.data} page={page}
                loading={r.loading} onChange={v => setFilter("page", v, false)} /></div>
              </div>
            </section>
          </div>
        </section>
        <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
          <h2 className="crm-home-band">{t("desktop.actions")}</h2>
          {(warehouseCategory==="ophthalmic_lenses"||warehouseCategory==="contact_lenses")&&user?.permissions.includes("stock.read")&&
            <Link to={"/warehouse/lenses?category="+warehouseCategory}>{local("Search by lens parameters","Cerca per gradazione")}</Link>}

          {user?.permissions.includes("products.write") && user.permissions.includes("products.create") &&
            <button type="button" disabled={checkingCategories} onClick={() => void beginProduct()}>
              <Plus aria-hidden="true" />{checkingCategories ? t("common.loading") : t("products.addProduct")}
            </button>}
          <Link to={productGridUrl(false, params)} onClick={event => switchGrid(event, false)} aria-label={t("products.listViewAria")} aria-current={!grid ? "page" : undefined}>
            <List aria-hidden="true"/>{local("List", "Elenco")}
          </Link>
          <Link to={productGridUrl(true, params)} onClick={event => switchGrid(event, true)} aria-label={t("products.gridViewAria")} aria-current={grid ? "page" : undefined}>
            <Grid2X2 aria-hidden="true"/>{local("Grid", "Griglia")}
          </Link>
          {canExport && <CsvDateRangeDialog
            title={t("products.exportProducts")} description={t("products.exportDescription")}
            caption={t("products.exportCsv")} cancelLabel={t("common.cancel")} busyLabel={t("common.loading")}
            fromLabel={t("products.exportFrom")} toLabel={t("products.exportTo")}
            from={exportFrom} to={exportTo}
            onFrom={(value) => { setExportFrom(value); setExportError(""); }}
            onTo={(value) => { setExportTo(value); setExportError(""); }}
            toRequired busy={exporting} error={exportError} open={exportOpen}
            onOpenChange={(open) => { setExportOpen(open); setExportError(""); }}
            onSubmit={() => void exportProducts()}
          />}
          <button type="button" onClick={r.reload} disabled={r.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button>
        </aside>
      </div>
    </div>
  );
}
