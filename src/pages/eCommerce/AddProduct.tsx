import "./product-editor-desktop.css";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CategoryPicker } from "./catalog-shared";
import { decimal, type Category, type Product } from "../../../../contracts/commerce";
import { ApiError } from "../../../../contracts/session";
import type { Page } from "../../../../contracts/customers";
type Values = {
  name: string;
  sku: string;
  barcode: string;
  brand: string;
  product_line: string;
  model: string;
  color: string;
  material: string;
  optical_attributes: string;
  warranty_months: number | null;
  tags: string;
  supplier_id: number | null;
  description: string;
  price: string;
  cost: string;
  category_id: number | null;
  low_stock_threshold: number;
  initial_quantity: number;
};
export default function AddProduct() {
  const { id } = useParams();
  return id ? <EditProduct id={id} /> : <ProductEditor />;
}
function EditProduct({ id }: { id: string }) {
  const { t, translateError } = useTranslation();
  const r = useApiResource<{ data: Product }>("/products/" + id);
  return (
    <>
      {r.error && <p role="alert">{translateError(r.error)}</p>}
      {!r.data ? (
        <p>{t("products.loadingProduct")}</p>
      ) : (
        <ProductEditor product={r.data.data} />
      )}
    </>
  );
}
function ProductEditor({ product }: { product?: Product }) {
  const { t, translateError, language } = useTranslation();
  const { user } = useSession();
  const navigate = useNavigate();
  const [key] = useState(() => crypto.randomUUID());
  const [checkingCategories, setCheckingCategories] = useState(!product);
  const suppliers = useApiResource<Page<{ id: number; name: string; code: string }>>(
    "/suppliers?active=1&page=1",
  );
  useEffect(() => {
    if (product) return;
    let current = true;
    void api
      .request<Page<Category>>("/product-categories?status=active&page=1")
      .then((categories) => {
        if (!current) return;
        if (!categories.data.length) {
          navigate("/product-categories?notice=category-required", { replace: true });
          return;
        }
        setCheckingCategories(false);
      })
      .catch((cause) => {
        if (!current) return;
        setCheckingCategories(false);
        toast.error(
          cause instanceof Error
            ? translateError(cause.message)
            : t("products.categoryCheckFailed"),
        );
      });
    return () => {
      current = false;
    };
  }, [navigate, product, t, translateError]);
  const form = useForm<Values>({
    defaultValues: {
      name: product?.name ?? "",
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      brand: product?.brand ?? "",
      product_line: product?.product_line ?? "",
      model: product?.model ?? "",
      color: product?.color ?? "",
      material: product?.material ?? "",
      optical_attributes: Object.entries(product?.optical_attributes ?? {}).map(([key, value]) => `${key}: ${value}`).join("\n"),
      warranty_months: product?.warranty_months ?? null,
      tags: (product?.tags ?? []).join(", "),
      supplier_id: product?.supplier_id ?? null,
      description: product?.description ?? "",
      price: product
        ? decimal(product.price_minor, product.price_decimals)
        : "",
      cost: product ? decimal(product.cost_minor ?? 0, product.price_decimals) : "",
      category_id: product?.category_id ?? null,
      low_stock_threshold: product?.low_stock_threshold ?? 1,
      initial_quantity: 0,
    },
  });
  const currency = product?.currency ?? user?.shop?.currency;
  if (
    !user?.permissions.includes("products.write") ||
    !user.permissions.includes(product ? "products.edit" : "products.create")
  )
    return <p role="alert">{t("error.cannotEditProducts")}</p>;
  const canCost = user.permissions.includes("financial.cost");
  if (product?.status === "archived")
    return (
      <div className="space-y-3">
        <p>{t("products.restoreBeforeEditing")}</p>
        <Button asChild>
          <Link to={"/products/" + product.id}>
            {t("products.viewProduct")}
          </Link>
        </Button>
      </div>
    );
  if (checkingCategories)
    return <p role="status">{t("products.checkingCategories")}</p>;
  const field = (
    name: keyof Values,
    label: string,
    options: { number?: boolean; max?: number } = {},
  ) => (
    <div className="space-y-2" key={name}>
      <Label htmlFor={"product-" + name}>{label}</Label>
      <Input
        id={"product-" + name}
        type={options.number ? "number" : "text"}
        min={options.number ? 0 : undefined}
        step={options.number ? 1 : undefined}
        maxLength={options.max}
        {...form.register(name, {
          required: name === "sku" ? false : t("products.requiredField", { label }),
          ...(options.number
            ? {
                valueAsNumber: true,
                min: {
                  value: 0,
                  message: t("products.mustBeZeroOrGreater"),
                },
                max: { value: 1000000, message: t("products.maximumValue") },
              }
            : {}),
        })}
      />
      {form.formState.errors[name] && (
        <p className="text-destructive" role="alert">
          {form.formState.errors[name]?.message}
        </p>
      )}
    </div>
  );
  return (
    <>
    <form
      className="crm-product-edit"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const { initial_quantity, optical_attributes, tags, cost, ...v } = values;
          const r = await api.request<{ data: Product }>(
            "/products" + (product ? "/" + product.id : ""),
            {
              method: product ? "PATCH" : "POST",
              body: JSON.stringify({
                ...v,
                ...(canCost ? { cost } : {}),
                optical_attributes: Object.fromEntries(optical_attributes.split("\n").map((line) => line.split(":")).filter(([key, value]) => key.trim() && value?.trim()).map(([key, value]) => [key.trim(), value.trim()])),
                tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
                ...(product
                  ? { version: product.version }
                  : { initial_quantity, creation_key: key }),
              }),
            },
          );
          toast.success(
            product ? t("products.productUpdated") : t("products.productCreated"),
          );
          navigate("/products/" + r.data.id);
        } catch (e) {
          toast.error(
            e instanceof Error
              ? translateError(e.message)
              : t("products.unableToSaveProduct"),
          );
          if (e instanceof ApiError)
            for (const [k, v] of Object.entries(e.errors))
              form.setError(k as keyof Values, {
                message: translateError(v[0]),
              });
        }
      }, () => toast.error(t("products.completeHighlightedFields")))}
    >
      <header className="crm-product-edit-title">
        <div>
          <h1 className="text-2xl font-semibold">
            {product ? t("products.editProduct") : t("products.addNewProduct")}
          </h1>
          <p className="text-muted-foreground">{t("ops.variant.skuHelp")}</p>
        </div>
      </header>
      {!currency && (
        <p role="alert" className="crm-product-edit-alert">
          {t("products.currencySetStart")}{" "}
          <Link className="underline" to="/shop/settings">
            {t("nav.shopSettings")}
          </Link>{" "}
          {t("products.currencySetEnd")}
        </p>
      )}
      <aside className="crm-product-edit-rail">
        <h2 className="crm-product-edit-band">{t("nav.inventory")}</h2>
        <nav aria-label={t("nav.inventory")}>
          <Link to="/products">{t("nav.products")}</Link>
          {user.permissions.includes("products.read") && <Link to="/product-categories">{t("products.productCategories")}</Link>}
          {user.permissions.includes("stock.read") && <Link to="/inventory">{t("nav.inventory")}</Link>}
        </nav>
        <h2 className="crm-product-edit-band">{t("home.context")}</h2>
        <p className="px-2 py-1 text-sm">{user.shop?.name}</p>
      </aside>
      <div className="crm-product-edit-main">
          <Card>
            <CardHeader>
              <CardTitle>{t("products.generalInformation")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {field("name", t("products.productName"), { max: 200 })}
              {field("sku", t("products.skuLabel"), { max: 80 })}
              <Controller
                control={form.control}
                name="category_id"
                rules={{ required: t("products.chooseCategory") }}
                render={({ field: f }) => (
                  <div>
                    <CategoryPicker
                      value={f.value}
                      onChange={f.onChange}
                      initial={product?.category}
                    />
                    {form.formState.errors.category_id && (
                      <p role="alert">
                        {form.formState.errors.category_id.message}
                      </p>
                    )}
                  </div>
                )}
              />
              <div className="space-y-2">
                <Label htmlFor="product-supplier">Default supplier</Label>
                <select
                  id="product-supplier"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register("supplier_id", { valueAsNumber: true })}
                >
                  <option value="">No default supplier</option>
                  {suppliers.data?.data.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name} ({supplier.code})
                    </option>
                  ))}
                </select>
              </div>
              {field("barcode", "Barcode", { max: 100 })}
              {field("brand", t("products.brand"), { max: 100 })}
              {field("product_line", "Product line", { max: 100 })}
              {field("model", t("products.model"), { max: 100 })}
              {field("color", t("products.color"), { max: 80 })}
              {field("material", "Material / lens index", { max: 100 })}
              {field("warranty_months", "Warranty (months)", { number: true })}
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="product-description">
                  {t("common.description")}
                </Label>
                <Textarea
                  id="product-description"
                  rows={5}
                  maxLength={10000}
                  {...form.register("description", {
                    required:
                      product?.status === "active"
                        ? t("products.activeNeedsDescription")
                        : false,
                  })}
                />
                {form.formState.errors.description && (
                  <p role="alert">
                    {form.formState.errors.description.message}
                  </p>
                )}
              </div>
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="product-optical-attributes">Optical specifications</Label>
                <Textarea id="product-optical-attributes" rows={3} placeholder="diameter: 14.2&#10;base_curve: 8.6" {...form.register("optical_attributes")} />
              </div>
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="product-tags">Tags</Label>
                <Input id="product-tags" placeholder="contact lens, monthly" {...form.register("tags")} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("products.pricing")}</CardTitle>
            </CardHeader>
            <CardContent className="crm-product-edit-pricing grid sm:grid-cols-2">
              {field(
                "price",
                t("products.priceLabel", {
                  currency: currency ?? t("products.chooseCurrency"),
                }),
                { max: 24 },
              )}
              {canCost && field(
                "cost",
                t("products.purchaseCost") + " (" + (currency ?? "") + ")",
                { max: 24 },
              )}
              <p className="text-sm text-muted-foreground">
                {t("products.priceHint")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("nav.inventory")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {!product &&
                user.permissions.includes("stock.write") &&
                field("initial_quantity", t("products.openingQuantity"), {
                  number: true,
                })}
              {field("low_stock_threshold", t("products.lowStockThreshold"), {
                number: true,
              })}
              <p className="md:col-span-2 text-sm text-muted-foreground">
                {product
                  ? t("products.existingStockNote")
                  : t("products.openingStockNote")}{" "}
                {t("products.availableStockNote")}
              </p>
            </CardContent>
          </Card>
      </div>
      <aside className="crm-product-edit-side">
        <section className="crm-product-edit-action">
          <h2 className="crm-product-edit-band">{t("desktop.actions")}</h2>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={product ? "/products/" + product.id : "/products"}>
              {t("common.cancel")}
            </Link>
          </Button>
          <Button
            type="submit"
            disabled={form.formState.isSubmitting || !currency}
          >
            {t("products.saveProduct")}
          </Button>
        </div>
        </section>
          <Card>
            <CardHeader>
              <CardTitle>{t("vista.publishTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p>{language === "it"
                ? "Salva il prodotto nel catalogo locale. La pubblicazione su Vista Express, se disponibile, è un'azione separata nella scheda del prodotto."
                : "Save the product to the local catalog first. Vista Express publication, when available, is a separate action on the product details page."}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("products.productImages")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p>
                {product
                  ? t("products.managePhotos")
                  : t("products.saveDraftThenUpload")}{" "}
                {t("products.requiredToActivate")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("common.status")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p>
                {product ? t("status." + product.status) : t("status.draft")}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("products.statusActionsNote")}
              </p>
            </CardContent>
          </Card>
      </aside>
    </form>
    {product && <div className="mt-6"><OperationsWorkspace module="variations" product={product} /></div>}
    </>
  );
}
