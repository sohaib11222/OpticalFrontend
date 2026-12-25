import { CrmLoading } from "@/components/ui/crm-loading";
import "./product-editor-desktop.css";
import { lensOptionSets } from "./warehouse-lens-search";
import { validInitialProductPhoto, completeProductErrorSection, type CompleteProductSection } from "./complete-product";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, type FieldErrors } from "react-hook-form";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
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
import { decimal, type Category } from "../../../../contracts/commerce";
import { ApiError } from "../../../../contracts/session";
import type { Page } from "../../../../contracts/customers";
import {
  prepareWarehouseAttributes, readWarehouseCategory, warehouseCategories, warehouseCategoryLabel, warehouseCopy, warehouseDecimal, warehouseFieldLabel,
  warehouseFields, warehouseProductUrl, type WarehouseAttribute, type WarehouseCategory, type WarehouseProduct,
} from "./warehouse-product";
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
  warehouse_category: WarehouseCategory | "";
  warehouse_attributes: Partial<Record<WarehouseAttribute, string>>;
  max_stock_threshold: number | null;
  minimum_selling_price: string;
  sale_price: string;
  vat_rate: string;
  front_image_id: number | null;
  side_image_id: number | null;
};
export default function AddProduct() {
  const { id } = useParams();
  return id ? <EditProduct id={id} /> : <ProductEditor />;
}
function EditProduct({ id }: { id: string }) {
  const { t, translateError } = useTranslation();
  const r = useApiResource<{ data: WarehouseProduct }>("/products/" + id);
  return (
    <>
      {r.error && <p role="alert">{translateError(r.error)}</p>}
      {!r.data ? (
        <CrmLoading label={t("products.loadingProduct")} variant="page" />
      ) : (
        <ProductEditor product={r.data.data} />
      )}
    </>
  );
}
export function ProductEditor({ product, stockEntry }: { product?: WarehouseProduct; stockEntry?: {
  category: WarehouseCategory | ""; prefill?: Partial<Pick<Values, "name" | "sku" | "description" | "brand" | "color" | "material" | "warehouse_attributes" | "supplier_id">>; onCreated: (product: WarehouseProduct) => void; onCancel: () => void; onSavingChange?: (saving: boolean) => void;
} }) {
  const { t, translateError, language } = useTranslation();
  const { user } = useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const embeddedEntry = Boolean(stockEntry);
  const warehouseMode=!embeddedEntry&&searchParams.get("warehouse")==="1";
  const local = (en: string, it: string) => warehouseCopy(language, en, it);
  const formPrice = (value: number | null | undefined) =>
    value == null ? "" : decimal(value, product?.price_decimals ?? 2);
  const [key] = useState(() => crypto.randomUUID());
  const completeEntry = embeddedEntry && !!user?.permissions.includes("products.read") && !!user?.permissions.includes("products.edit") && !!user?.permissions.includes("products.archive");
  const [section, setSection] = useState<CompleteProductSection>("general");
  const [frontPhoto, setFrontPhoto] = useState<File | null>(null);
  const [sidePhoto, setSidePhoto] = useState<File | null>(null);
  const [photoErrors, setPhotoErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const submitLock = useRef(false);
  const [savingComplete, setSavingComplete] = useState(false);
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
          if (embeddedEntry) {
            setCheckingCategories(false);
            toast.error(t("products.chooseCategory"));
            return;
          }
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
  }, [navigate, product, t, translateError, embeddedEntry]);
  const form = useForm<Values>({
    shouldFocusError: !completeEntry,
    defaultValues: {
      name: product?.name ?? stockEntry?.prefill?.name ?? "",
      sku: product?.sku ?? stockEntry?.prefill?.sku ?? "",
      barcode: product?.barcode ?? "",
      brand: product?.brand ?? stockEntry?.prefill?.brand ?? "",
      product_line: product?.product_line ?? "",
      model: product?.model ?? "",
      color: product?.color ?? stockEntry?.prefill?.color ?? "",
      material: product?.material ?? stockEntry?.prefill?.material ?? "",
      optical_attributes: Object.entries(product?.optical_attributes ?? {}).map(([key, value]) => `${key}: ${value}`).join("\n"),
      warranty_months: product?.warranty_months ?? null,
      tags: (product?.tags ?? []).join(", "),
      supplier_id: product?.supplier_id ?? stockEntry?.prefill?.supplier_id ?? null,
      description: product?.description ?? stockEntry?.prefill?.description ?? "",
      price: product
        ? decimal(product.price_minor, product.price_decimals)
        : "",
      cost: product ? decimal(product.cost_minor ?? 0, product.price_decimals) : "",
      category_id: product?.category_id ?? null,
      low_stock_threshold: product?.low_stock_threshold ?? 1,
      initial_quantity: 0,
      warehouse_category: product ? readWarehouseCategory(product.warehouse_category) : stockEntry?.category || readWarehouseCategory(searchParams.get("warehouse_category")),
      warehouse_attributes: product?.warehouse_attributes ?? stockEntry?.prefill?.warehouse_attributes ?? {},
      max_stock_threshold: product?.max_stock_threshold ?? null,
      minimum_selling_price: formPrice(product?.minimum_selling_price_minor),
      sale_price: formPrice(product?.sale_price_minor),
      vat_rate: product?.vat_rate == null ? "" : String(product.vat_rate),
      front_image_id: product?.front_image_id ?? null,
      side_image_id: product?.side_image_id ?? null,
    },
  });
  const currency = product?.currency ?? user?.shop?.currency;
  const selectPhoto = (slot: "front_photo" | "side_photo", file: File | null) => {
    const set = slot === "front_photo" ? setFrontPhoto : setSidePhoto;
    if (file && !validInitialProductPhoto(file)) {
      set(null);
      setPhotoErrors(current => ({ ...current, [slot]: local("Choose a PNG, JPEG or WebP photograph up to 10 MB.", "Scegli una foto PNG, JPEG o WebP fino a 10 MB.") }));
      return;
    }
    set(file);
    setPhotoErrors(current => ({ ...current, [slot]: "" }));
    setSaveError("");
  };
  const showErrorSection = (keys: string[]) => {
    if (!completeEntry) return;
    const next = completeProductErrorSection(keys);
    if (next) setSection(next);
  };
  const invalid = (errors: FieldErrors<Values>) => {
    showErrorSection(Object.keys(errors));
    const message = t("products.completeHighlightedFields");
    if (completeEntry) setSaveError(message);
    toast.error(message);
  };
  if (
    !user?.permissions.includes("products.write") ||
    !user.permissions.includes(product ? "products.edit" : "products.create")
  )
    return <p role="alert">{t("error.cannotEditProducts")}</p>;
  const canCost = user.permissions.includes("financial.cost");
  const canMargin = canCost && user.permissions.includes("financial.margin");
  const warehouseCategory = form.watch("warehouse_category");
  const fields = warehouseFields(warehouseCategory);
  const gallery = product?.images?.filter(image => image.scan_status === "clean" && !image.archived_at) ?? [];
  const backToCatalog = warehouseProductUrl("/products", warehouseCategory);
  const stockLocationLink = "/inventory";
  const readOnlyPricing = [
    ...(canCost ? [
      [local("Supplier list price", "Prezzo di listino fornitore"), formPrice(product?.supplier_list_price_minor)],
      [local("Average purchase cost", "Costo medio di acquisto"), formPrice(product?.average_cost_minor)],
    ] : []),
    ...(canMargin ? [
      [local("Markup", "Ricarico"), product?.markup_percent == null ? null : product.markup_percent + "%"],
      [local("Profit margin", "Margine"), product?.profit_margin_percent == null ? null : product.profit_margin_percent + "%"],
    ] : []),
  ];
  if (product?.status === "archived")
    return (
      <div className="space-y-3">
        <p>{t("products.restoreBeforeEditing")}</p>
        <Button asChild>
          <Link to={"/products/" + product.id+(warehouseMode?"?warehouse=1":"")}>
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
    options: { number?: boolean; max?: number; optional?: boolean } = {},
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
          required: name === "sku" || options.optional ? false : t("products.requiredField", { label }),
          ...(options.number
            ? {
                setValueAs: (value) => value === "" || value == null ? null : Number(value),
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
      className={"crm-product-edit" + (completeEntry ? " crm-product-edit-complete" : "")}
      aria-busy={savingComplete}
      noValidate={completeEntry}
      onSubmit={form.handleSubmit(async (values) => {
        if (submitLock.current) return;
        if (completeEntry) {
          setSaveError("");
          if (!frontPhoto || Object.values(photoErrors).some(Boolean)) {
            if (!frontPhoto) setPhotoErrors(current => ({ ...current, front_photo: local("Choose a front photograph before saving.", "Scegli una foto frontale prima di salvare.") }));
            setSaveError(local("Check the product photographs before saving.", "Controlla le foto del prodotto prima di salvare."));
            return;
          }
          if (!values.description.trim()) {
            form.setError("description", { message: t("products.activeNeedsDescription") });
            setSection("general");
            return;
          }
        }
        submitLock.current = true;
        if (completeEntry) { setSavingComplete(true); stockEntry?.onSavingChange?.(true); }
        try {
          const { initial_quantity, optical_attributes, tags, cost, warehouse_category,
            warehouse_attributes, minimum_selling_price, front_image_id, side_image_id, ...v } = values;
          const keptOpticalAttributes = Object.fromEntries(optical_attributes.split("\n").flatMap((line) => {
            const divider = line.indexOf(":");
            const key = line.slice(0, divider).trim();
            const value = line.slice(divider + 1).trim();
            return divider > 0 && key && value ? [[key, value]] : [];
          }));
          const photos = [front_image_id, side_image_id].map(id => gallery.some(image => image.id === id) ? id : null);
          if (photos[0] != null && photos[0] === photos[1]) {
            form.setError("side_image_id", { message: local("Choose a different side photograph.", "Seleziona una foto laterale diversa.") });
            return;
          }
          if (v.max_stock_threshold != null && v.max_stock_threshold < v.low_stock_threshold) {
            form.setError("max_stock_threshold", { message: local("Maximum cannot be below minimum stock.", "Il massimo non può essere inferiore alla scorta minima.") });
            if (completeEntry) setSection("pricing");
            return;
          }
          const payload = {
                ...v,
                ...(canCost ? { cost, minimum_selling_price: warehouseDecimal(minimum_selling_price) } : {}),
                sale_price: warehouseDecimal(v.sale_price),
                vat_rate: warehouseDecimal(v.vat_rate),
                optical_attributes: keptOpticalAttributes,
                warehouse_category: warehouse_category || null,
                warehouse_attributes: prepareWarehouseAttributes(warehouse_category, warehouse_attributes),
                ...(product ? { front_image_id: photos[0], side_image_id: photos[1] } : {}),
                tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
                ...(product
                  ? { version: product.version }
                  : { initial_quantity: stockEntry ? 0 : initial_quantity, creation_key: key }),
          };
          let body: BodyInit = JSON.stringify(payload);
          if (completeEntry && frontPhoto) {
            const multipart = new FormData();
            multipart.append("details", JSON.stringify(payload));
            multipart.append("front_photo", frontPhoto);
            if (sidePhoto) multipart.append("side_photo", sidePhoto);
            body = multipart;
          }
          const r = await api.request<{ data: WarehouseProduct }>(
            completeEntry ? "/products/complete" : "/products" + (product ? "/" + product.id : ""),
            { method: product ? "PATCH" : "POST", body },
          );
          toast.success(
            product ? t("products.productUpdated") : t("products.productCreated"),
          );
          if (stockEntry && !product) stockEntry.onCreated(r.data);
          else navigate("/products/" + r.data.id+(warehouseMode?"?warehouse=1":""));
        } catch (e) {
          toast.error(
            e instanceof Error
              ? translateError(e.message)
              : t("products.unableToSaveProduct"),
          );
          if (completeEntry) setSaveError(e instanceof Error ? translateError(e.message) : t("products.unableToSaveProduct"));
          if (e instanceof ApiError) {
            showErrorSection(Object.keys(e.errors));
            for (const [k, v] of Object.entries(e.errors)) {
              const fieldName = k.replace(/^details\./, "");
              if (fieldName === "front_photo" || fieldName === "side_photo") {
                setPhotoErrors(current => ({ ...current, [fieldName]: translateError(v[0]) }));
              } else form.setError(fieldName as keyof Values, { message: translateError(v[0]) });
            }
          }
        } finally {
          submitLock.current = false;
          if (completeEntry) { setSavingComplete(false); stockEntry?.onSavingChange?.(false); }
        }
      }, invalid)}
    >
      <header className="crm-product-edit-title">
        <div>
          <h1 className="text-2xl font-semibold">
            {product ? t("products.editProduct") : t("products.addNewProduct")}
          </h1>
          <p className="text-muted-foreground">{completeEntry ? local("Complete details and photos, then save once. Stock will be added only when the stock entry is confirmed.", "Completa dati e foto, quindi salva una sola volta. Le scorte vengono aggiornate solo alla conferma del carico.") : t("ops.variant.skuHelp")}</p>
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
        <h2 className="crm-product-edit-band">{t("nav.products")}</h2>
        <nav aria-label={t("nav.products")}>
          {completeEntry ? <>
            <button type="button" aria-pressed={section === "general"} onClick={() => setSection("general")}>{t("products.generalInformation")}</button>
            {fields.length > 0 && <button type="button" aria-pressed={section === "attributes"} onClick={() => setSection("attributes")}>{local("Category attributes", "Attributi categoria")}</button>}
            <button type="button" aria-pressed={section === "pricing"} onClick={() => setSection("pricing")}>{local("Pricing & stock", "Prezzi e scorte")}</button>
            <button type="button" className="crm-product-edit-photo-nav" onClick={() => document.getElementById("stock-entry-product-actions")?.scrollIntoView({block:"start"})}>{local("Photos & save", "Foto e salvataggio")}</button>
          </> : stockEntry ? <button type="button" onClick={stockEntry.onCancel}>{local("Return to stock entry", "Torna al carico merce")}</button> : <Link to={backToCatalog}>{t("nav.products")}</Link>}
          {!stockEntry && user.permissions.includes("products.read") && <Link to="/product-categories">{t("products.productCategories")}</Link>}
        </nav>
        <h2 className="crm-product-edit-band">{t("home.context")}</h2>
        <p className="px-2 py-1 text-sm">{user.shop?.name}</p>
      </aside>
      <div className="crm-product-edit-main">
          {completeEntry && saveError && <p role="alert" className="crm-product-edit-error">{saveError}</p>}
          <div className="crm-product-edit-section" hidden={completeEntry && section !== "general"}>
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
                <Label htmlFor="product-supplier">{local("Default supplier", "Fornitore predefinito")}</Label>
                <select
                  id="product-supplier"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  {...form.register("supplier_id", { setValueAs: (value) => value === "" || value == null ? null : Number(value) })}
                >
                  <option value="">{local("No default supplier", "Nessun fornitore predefinito")}</option>
                  {suppliers.data?.data.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name} ({supplier.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-warehouse-category">{local("Warehouse category", "Categoria di magazzino")}</Label>
                <select id="product-warehouse-category" {...form.register("warehouse_category")}
                  className="flex h-9 w-full border border-input bg-background px-3 text-sm">
                  <option value="">{local("Unclassified (legacy)", "Non classificato (catalogo storico)")}</option>
                  {warehouseCategories.map(category => <option value={category} key={category}>{warehouseCategoryLabel(category, language)}</option>)}
                </select>
                {form.formState.errors.warehouse_category && <p role="alert">{form.formState.errors.warehouse_category.message}</p>}
              </div>
              {field("barcode", local("Barcode (EAN / GTIN)", "Codice a barre (EAN / GTIN)"), { max: 100, optional: true })}
              <div className="space-y-2">
                <Label htmlFor="product-internal-code">{local("Internal product code", "Codice articolo interno")}</Label>
                <Input id="product-internal-code" readOnly value={product?.internal_code ?? ""} placeholder={local("Generated automatically", "Generato automaticamente")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-internal-barcode">{local("Generated internal barcode", "Codice a barre interno generato")}</Label>
                <Input id="product-internal-barcode" readOnly value={product?.internal_barcode ?? ""} placeholder={local("Generated when no barcode is supplied", "Generato in assenza di codice a barre")} />
              </div>
              {field("brand", t("products.brand"), { max: 100 })}
              {field("product_line", local("Collection / product line", "Collezione / linea"), { max: 100, optional: true })}
              {field("model", t("products.model"), { max: 100 })}
              {field("color", t("products.color"), { max: 80 })}
              {field("material", local("Material", "Materiale"), { max: 100, optional: true })}
              {field("warranty_months", local("Warranty (months)", "Garanzia (mesi)"), { number: true, optional: true })}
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
                      product?.status === "active" || completeEntry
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
                <Label htmlFor="product-optical-attributes">{local("Additional optical attributes", "Attributi ottici aggiuntivi")}</Label>
                <Textarea id="product-optical-attributes" rows={3} placeholder="diameter: 14.2&#10;base_curve: 8.6" {...form.register("optical_attributes")} />
              </div>
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="product-tags">{local("Tags", "Etichette")}</Label>
                <Input id="product-tags" placeholder="contact lens, monthly" {...form.register("tags")} />
              </div>
            </CardContent>
          </Card>
          </div>
          <div className="crm-product-edit-section" hidden={completeEntry && section !== "attributes"}>
          {fields.length > 0 && <Card>
            <CardHeader><CardTitle>{warehouseCategory && warehouseCategoryLabel(warehouseCategory, language)}</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {fields.map((key) => {
                const name: `warehouse_attributes.${WarehouseAttribute}` = `warehouse_attributes.${key}`;
                const id = "product-warehouse-" + key;
                const label = warehouseFieldLabel(key, language);
                const inputMode = ["frame_size", "bridge_size", "temple_length", "refractive_index", "sphere", "cylinder", "axis", "addition", "diameter", "base_curve", "lenses_per_box", "volume", "pack_size"].includes(key) ? "decimal" : "text";
                const error = form.formState.errors.warehouse_attributes?.[key]?.message;
                const lensOptions = key === "geometry" || key === "replacement_frequency" || key === "addition_grade" ? lensOptionSets[key] : null;
                const legacyValue = lensOptions ? form.watch(name) : undefined;
                return <div className={"space-y-2" + (key === "notes" ? " md:col-span-2" : "")} key={key}>
                  <Label htmlFor={id}>{label}</Label>
                  {key === "notes"
                    ? <Textarea id={id} rows={2} maxLength={2000} {...form.register(name)} />
                    : key === "polarisation"
                      ? <select id={id} className="h-9 w-full border border-input bg-background px-3 text-sm" {...form.register(name)}>
                          <option value="">{local("Not specified", "Non specificata")}</option>
                          <option value="yes">{local("Yes", "Sì")}</option>
                          <option value="no">{local("No", "No")}</option>
                        </select>
                      : lensOptions
                        ? <select id={id} className="h-9 w-full border border-input bg-background px-3 text-sm" {...form.register(name)}>
                            <option value="">{local("Not specified", "Non specificata")}</option>
                            {legacyValue && !lensOptions.some(([id])=>id===legacyValue) && <option value={legacyValue}>{legacyValue}</option>}
                            {lensOptions.map(([value,en,it])=><option key={value} value={value}>{local(en,it)}</option>)}
                          </select>
                        : <Input id={id} inputMode={inputMode} maxLength={150} {...form.register(name)} />}
                  {error && <p role="alert">{error}</p>}
                </div>;
              })}
              {warehouseCategory === "contact_lenses" && <p className="md:col-span-2 text-sm text-muted-foreground">
                {local("Capture lot and expiration as part of stock receiving, not in the product master record.", "Registra lotto e scadenza al ricevimento, non nella scheda anagrafica.")}
              </p>}
            </CardContent>
          </Card>}
          </div>
          <div className="crm-product-edit-section" hidden={completeEntry && section !== "pricing"}>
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
                { max: 24, optional: true },
              )}
              {canCost && field("minimum_selling_price", local("Minimum selling price", "Prezzo minimo di vendita"), { max: 24, optional: true })}
              {field("sale_price", local("Sale price", "Prezzo promozionale"), { max: 24, optional: true })}
              {field("vat_rate", local("VAT rate (%)", "Aliquota IVA (%)"), { max: 6, optional: true })}
              {readOnlyPricing.map(([label, value]) => <div className="space-y-2" key={label}>
                <Label>{label}</Label><output className="block">{value || "—"}</output>
              </div>)}
              {warehouseCategory && <p className="text-sm text-muted-foreground sm:col-span-2">
                {local("Pricing metadata does not change checkout pricing or discount rules.", "I dati commerciali non cambiano i prezzi o le regole di sconto in cassa.")}
              </p>}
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
              {!product && !stockEntry &&
                user.permissions.includes("stock.write") &&
                field("initial_quantity", t("products.openingQuantity"), {
                  number: true,
                })}
              {field("low_stock_threshold", t("products.lowStockThreshold"), {
                number: true,
              })}
              {field("max_stock_threshold", local("Maximum stock level", "Scorta massima"), { number: true, optional: true })}
              <p className="md:col-span-2 text-sm text-muted-foreground">
                {stockEntry ? local("Opening quantity is zero. Stock changes only when the receipt is confirmed.", "Quantità iniziale zero. Le giacenze cambiano solo alla conferma del carico.") : product
                  ? t("products.existingStockNote")
                  : t("products.openingStockNote")}{" "}
                {t("products.availableStockNote")}
              </p>
            </CardContent>
          </Card>
          </div>
      </div>
      <aside className="crm-product-edit-side">
        <section className="crm-product-edit-action" id={completeEntry ? "stock-entry-product-actions" : undefined}>
          <h2 className="crm-product-edit-band">{t("desktop.actions")}</h2>
        <div className="flex gap-2">
          {stockEntry ? <Button type="button" variant="outline" onClick={stockEntry.onCancel} disabled={form.formState.isSubmitting || savingComplete}>{t("common.cancel")}</Button> :
          <Button variant="outline" asChild>
            <Link to={product ? "/products/" + product.id+(warehouseMode?"?warehouse=1":"") : warehouseMode?"/inventory":backToCatalog}>{t("common.cancel")}</Link>
          </Button>}
          <Button
            type="submit"
            disabled={form.formState.isSubmitting || savingComplete || !currency}
          >
            {savingComplete ? local("Saving product and photos…", "Salvataggio prodotto e foto…") : stockEntry && !completeEntry ? local("Save draft product", "Salva prodotto in bozza") : t("products.saveProduct")}
          </Button>
        </div>
        {!stockEntry && user.permissions.includes("stock.read") &&
          <Link className="mx-2 my-1 inline-block underline" to={stockLocationLink}>{t("products.stockBalances")}</Link>}
        </section>
          {!completeEntry && <Card>
            <CardHeader>
              <CardTitle>{t("vista.publishTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p>{language === "it"
                ? "Salva il prodotto nel catalogo locale. La pubblicazione su Vista Express, se disponibile, è un'azione separata nella scheda del prodotto."
                : "Save the product to the local catalog first. Vista Express publication, when available, is a separate action on the product details page."}</p>
            </CardContent>
          </Card>}
          <Card>
            <CardHeader>
              <CardTitle>{t("products.productImages")}</CardTitle>
            </CardHeader>
            <CardContent>
              {completeEntry ? <>
                <p>{local("Front photo required; side photo optional. JPEG, PNG or WebP, up to 10 MB each.", "Foto frontale obbligatoria; laterale facoltativa. JPEG, PNG o WebP, fino a 10 MB ciascuna.")}</p>
                <NewProductPhoto slot="front" label={local("Front photo", "Foto frontale")} file={frontPhoto} error={photoErrors.front_photo} disabled={form.formState.isSubmitting || savingComplete} onChange={file => selectPhoto("front_photo", file)} removeLabel={local("Remove photo", "Rimuovi foto")} chooseLabel={local("Choose photo", "Scegli foto")} replaceLabel={local("Replace photo", "Sostituisci foto")} />
                <NewProductPhoto slot="side" label={local("Side photo", "Foto laterale")} file={sidePhoto} error={photoErrors.side_photo} disabled={form.formState.isSubmitting || savingComplete} onChange={file => selectPhoto("side_photo", file)} removeLabel={local("Remove photo", "Rimuovi foto")} chooseLabel={local("Choose photo", "Scegli foto")} replaceLabel={local("Replace photo", "Sostituisci foto")} />
                <p>{local("Images are safety-checked and saved with the product.", "Le immagini vengono controllate e salvate con il prodotto.")}</p>
              </> : <p>
                {product
                  ? t("products.managePhotos")
                  : t("products.saveDraftThenUpload")}{" "}
                {t("products.requiredToActivate")}
                {stockEntry && !completeEntry && <strong> {local("Your permissions allow drafts only. An authorized operator must add photos and activate this product.", "I tuoi permessi consentono solo bozze. Un operatore autorizzato deve aggiungere le foto e attivare il prodotto.")}</strong>}
              </p>}
              {product && ([["front_image_id", local("Front photo", "Foto frontale")], ["side_image_id", local("Side photo", "Foto laterale")]] as const)
                .map(([name, label]) => <div className="mt-2 space-y-1" key={name}>
                  <Label htmlFor={"product-" + name}>{label}</Label>
                  <select id={"product-" + name} className="h-9 w-full border bg-background px-2 text-sm"
                    {...form.register(name, { setValueAs: (value) => value === "" || value == null ? null : Number(value) })}>
                    <option value="">{local("Not assigned", "Non assegnata")}</option>
                    {gallery.map(image => <option key={image.id} value={image.id}>{image.filename}</option>)}
                  </select>
                  {form.formState.errors[name] && <p role="alert">{form.formState.errors[name]?.message}</p>}
                </div>)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("common.status")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p>
                {product ? t("status." + product.status) : completeEntry ? local("Active after successful save", "Attivo dopo il salvataggio") : t("status.draft")}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {completeEntry ? local("Local catalog only. Saving does not publish to Vista Express or change stock.", "Solo catalogo locale. Il salvataggio non pubblica su Vista Express e non modifica le scorte.") : t("products.statusActionsNote")}
              </p>
            </CardContent>
          </Card>
      </aside>
    </form>
    {product && <div className="mt-6"><OperationsWorkspace module="variations" product={product} /></div>}
    </>
  );
}



function NewProductPhoto({ slot, label, file, error, disabled, onChange, removeLabel, chooseLabel, replaceLabel }: {
  slot: "front" | "side"; label: string; file: File | null; error?: string; disabled: boolean;
  onChange: (file: File | null) => void; removeLabel: string; chooseLabel: string; replaceLabel: string;
}) {
  const [preview, setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const id = "new-product-photo-" + slot;
  return <div className="crm-new-product-photo">
    <Label htmlFor={id}>{label}</Label>
    {preview && <img src={preview} alt={label} />}
    <input id={id} ref={input} className="crm-new-product-photo-file" tabIndex={-1} type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled}
      aria-invalid={!!error} aria-required={slot === "front"} aria-describedby={error ? id+"-error" : undefined}
      onChange={event => { if (event.target.files?.[0]) onChange(event.target.files[0]); if (input.current) input.current.value = ""; }} />
    {file && <span className="crm-new-product-photo-filename" title={file.name}>{file.name}</span>}
    <div>
      <Button type="button" variant="outline" disabled={disabled} aria-label={(file ? replaceLabel : chooseLabel)+": "+label} onClick={() => input.current?.click()}>{file ? replaceLabel : chooseLabel}</Button>
      {(file || error) && <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange(null)}>{removeLabel}</Button>}
    </div>
    {error && <p id={id+"-error"} role="alert" className="crm-product-edit-error">{error}</p>}
  </div>;
}
