import type { VistaStatus } from "../../../../contracts/vista";
import SourceLinks from "@/pages/integrations/SourceLinks";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, Minus, Plus, Search, Grid2X2, List } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [stock, setStock] = useState("all");
  const [sort, setSort] = useState("name");
  const [category, setCategory] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [checkingCategories, setCheckingCategories] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportFrom, setExportFrom] = useState(inputDateToday);
  const [exportTo, setExportTo] = useState(inputDateToday);
  const [adjustingProduct, setAdjustingProduct] = useState<number | null>(null);
  const q = new URLSearchParams({ search, sort, page: String(page) });
  if (status !== "all") q.set("status", status);
  if (stock !== "all") q.set("stock", stock);
  if (category) q.set("category_id", String(category));
  const r = useApiResource<Page<Product>>("/products?" + q);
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
      navigate("/products/new");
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
    if (!exportFrom || !exportTo || exportFrom > exportTo) {
      toast.error(t("products.exportDateInvalid"));
      return;
    }
    setExporting(true);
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
      toast.error(cause instanceof Error ? translateError(cause.message) : t("products.exportFailed"));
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
    <div className="space-y-6">
      <SourceLinks kind="products" />
      <div className="flex flex-wrap justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("nav.products")}</h1>
          <p className="text-muted-foreground">
            {t("products.pageSubtitle")}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {canExport && <Button variant="outline" onClick={() => setExportOpen(true)}><Download className="size-4" />{t("products.exportCsv")}</Button>}
          <Button asChild variant="outline">
            <Link to="/product-categories">{t("nav.categories")}</Link>
          </Button>
          {user?.permissions.includes("stock.read") && (
            <Button asChild variant="outline">
              <Link to="/inventory">{t("nav.inventory")}</Link>
            </Button>
          )}
          {user?.permissions.includes("products.write") && user.permissions.includes("products.create") && (
            <Button disabled={checkingCategories} onClick={() => void beginProduct()}>
                <Plus className="h-4 w-4" />
                {checkingCategories ? t("common.loading") : t("products.addProduct")}
            </Button>
          )}
        </div>
      </div>
      {!user?.shop?.currency && (
        <Card>
          <CardContent className="p-5">
            {t("products.currencyWarningStart")}{" "}
            <Link className="underline" to="/shop/settings">
              {t("nav.shopSettings")}
            </Link>{" "}
            {t("products.currencyWarningEnd")}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader className="flex flex-row justify-between flex-wrap gap-3 border-b">
          <div>
            <CardTitle>{t("products.catalogTitle")}</CardTitle>
            <CardDescription>
              {t("products.matchingProducts", { count: r.data?.total ?? 0 })}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              asChild
              variant={!grid ? "default" : "outline"}
              aria-label={t("products.listViewAria")}
            >
              <Link to="/products">
                <List />
              </Link>
            </Button>
            <Button
              asChild
              variant={grid ? "default" : "outline"}
              aria-label={t("products.gridViewAria")}
            >
              <Link to="/products/grid">
                <Grid2X2 />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 p-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="product-search">{t("products.searchProducts")}</Label>
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4" />
                <Input
                  id="product-search"
                  className="pl-9"
                  placeholder={t("products.searchPlaceholder")}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <Choice
                  label={t("products.statusFilterLabel")}
                  value={status}
                  options={[
                    ["all", t("products.allStatuses")],
                    ["active", t("status.active")],
                    ["draft", t("status.draft")],
                    ["archived", t("status.archived")],
                  ]}
                  onChange={(v) => {
                    setStatus(v);
                    setPage(1);
                  }}
                />
                <Choice
                  label={t("products.stockFilterLabel")}
                  value={stock}
                  options={[
                    ["all", t("products.allStock")],
                    ["available", t("products.available")],
                    ["low", t("products.lowStock")],
                    ["out", t("products.outOfStock")],
                  ]}
                  onChange={(v) => {
                    setStock(v);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <CategoryPicker
              all
              value={category}
              onChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
            />
            <div className="space-y-3">
              <Choice
                label={t("products.sortLabel")}
                value={sort}
                options={[
                  ["name", t("products.sortName")],
                  ["newest", t("products.sortNewest")],
                  ["price_asc", t("products.sortPriceAsc")],
                  ["price_desc", t("products.sortPriceDesc")],
                ]}
                onChange={(v) => {
                  setSort(v);
                  setPage(1);
                }}
              />
              <Button variant="outline" onClick={r.reload} disabled={r.loading}>
                {t("common.refresh")}
              </Button>
            </div>
          </div>
          {r.error && (
            <p role="alert" className="text-destructive">
              {translateError(r.error)}
            </p>
          )}
          {r.loading && <p role="status">{t("products.loadingProducts")}</p>}
          {grid ? (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {r.data?.data.map((p) => (
                <Card key={p.id}>
                  <CardContent className="space-y-3 p-5">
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
            <div className="overflow-x-auto">
            <Table className="min-w-[1220px]">
              <TableHeader>
                <TableRow>
                  {[
                    t("products.colProduct"),
                    t("products.colSku"),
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
                {r.data?.data.map((p) => {
                  const stockTotals = productStock(p);
                  const adjusting = adjustingProduct === p.id;
                  return <TableRow key={p.id}>
                    <TableCell className="min-w-48"><Link className="font-medium underline" to={"/products/" + p.id}>{p.name}</Link></TableCell>
                    <TableCell className="whitespace-nowrap">{p.sku}</TableCell>
                    <TableCell>{p.category.name}</TableCell>
                    <TableCell className="max-w-44 truncate" title={stockTotals.locations}>{stockTotals.locations || "—"}</TableCell>
                    <TableCell>{stockTotals.onHand}</TableCell>
                    <TableCell>{stockTotals.reserved}</TableCell>
                    <TableCell>{stockTotals.available}</TableCell>
                    <TableCell>{p.low_stock_threshold}</TableCell>
                    <TableCell className="whitespace-nowrap">{money(p)}</TableCell>
                    <TableCell className="space-y-1"><Badge variant="outline">{t("status." + p.status)}</Badge>{stockTotals.available <= p.low_stock_threshold && <Badge variant="outline" className="block w-fit">{t("products.lowStock")}</Badge>}</TableCell>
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
          <Paging
            data={r.data}
            page={page}
            loading={r.loading}
            onChange={setPage}
          />
        </CardContent>
      </Card>
      <Dialog open={exportOpen} onOpenChange={(open) => { if (!exporting) setExportOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("products.exportProducts")}</DialogTitle>
            <DialogDescription>{t("products.exportDescription")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="products-export-from">{t("products.exportFrom")}</Label><Input id="products-export-from" type="date" value={exportFrom} max={exportTo || undefined} onChange={(event) => setExportFrom(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="products-export-to">{t("products.exportTo")}</Label><Input id="products-export-to" type="date" value={exportTo} min={exportFrom || undefined} onChange={(event) => setExportTo(event.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={exporting} onClick={() => setExportOpen(false)}>{t("common.cancel")}</Button>
            <Button type="button" disabled={exporting} onClick={() => void exportProducts()}><Download className="size-4" />{exporting ? t("common.loading") : t("products.exportCsv")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
