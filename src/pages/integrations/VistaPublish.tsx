import {
  VistaCommonSections,
  VistaEditorProvider,
  VistaImagePicker,
  VistaContactCategory,
  VistaStepNavigation,
} from "../../../../contracts/VistaEditor";
import { vistaStepForField } from "../../../../contracts/vista-form";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Choice } from "@/pages/eCommerce/catalog-shared";
import type { Product } from "../../../../contracts/commerce";
import {
  type VistaStatus,
  type PublicationState,
  type VistaMetadata,
} from "../../../../contracts/vista";
import { VistaFields } from "./VistaFields";
import {
  initialVistaValues,
  selectVistaCategory,
  vistaSubcategories,
  publicationValues,
  vistaAllocatedTotal,
  vistaContactLensIsColored,
  type VistaValues,
} from "../../../../contracts/vista-form";
import type { VistaField } from "../../../../contracts/vista";
import { useTranslation } from "@/i18n";
import { VistaAllocationTable, VistaPublishDesk, VistaPublishSummary, publicationFormId, publicationPanels, publishLabels, type PublicationPanel } from "./VistaPublishDesk";

export default function VistaPublish({
  product,
  refresh,
  editor = false,
  resourceError,
  resourceBusy,
}: {
  product: Product;
  editor?: boolean;
  resourceError?: string;
  resourceBusy?: boolean;
  refresh: () => void;
}) {
  const { user } = useSession();
  const navigate = useNavigate();
  const initialized = useRef(false);
  const { t, language, translateError } = useTranslation();
  const labels = publishLabels[language];
  const c = useApiResource<VistaStatus>("/integrations/vista");
  const q = useApiResource<PublicationState>(
    "/products/" + product.id + "/vista",
  );
  const [meta, setMeta] = useState<VistaMetadata>();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<VistaValues>({});
  const [quantity, setQuantity] = useState(0);
  const [step, setStep] = useState(0);
  const [panel, setPanel] = useState<PublicationPanel>("product");
  const firstInvalid = useRef(false);
  const contact = values.product_type === "contact_lens";
  const coloredContact = Boolean(
    contact && meta && vistaContactLensIsColored(values, meta),
  );
  const allocatedTotal = vistaAllocatedTotal(values);
  const quantityForPublication = allocatedTotal ?? quantity;
  const categoryFields =
    meta?.data.categories.find((c) => c.id === Number(values.category_id))
      ?.fields ?? [];
  const visibleCategoryFields: VistaField[] = (!contact || coloredContact
    ? categoryFields
    : categoryFields
        .filter(
          (field) =>
            !["variants", "contact_lens_colour_stock"].includes(field.key),
        )
        .map((field) =>
          field.key === "contact_lens_packs"
            ? {
                ...field,
                fields: field.fields?.filter(
                  (child) => child.key !== "variant_keys",
                ),
              }
            : field,
        )) as VistaField[];
  const [key, setKey] = useState(crypto.randomUUID());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const notifiedOperations = useRef(new Map<number, string>());
  const pub = q.data?.data;
  const pending = q.data?.operations.some((o) =>
    ["pending", "processing", "uncertain"].includes(o.status),
  );
  const can =
    user?.permissions.includes("integrations.publish") &&
    user.permissions.includes("stock.write") &&
    user.permissions.includes("products.write");
  const { reload: reloadPublication, loading: loadingPublication } = q;

  useEffect(() => {
    if (!pending || loadingPublication) return;
    const timer = setTimeout(() => {
      reloadPublication();
      refresh();
    }, 5000);
    return () => clearTimeout(timer);
  }, [pending, reloadPublication, loadingPublication, refresh]);

  useEffect(() => {
    for (const operation of q.data?.operations ?? []) {
      const previous = notifiedOperations.current.get(operation.id);
      if (previous === operation.status) continue;
      notifiedOperations.current.set(operation.id, operation.status);
      if (operation.status === "completed") {
        toast.success(t("vista.publishedToast", { id: operation.id }));
      } else if (["uncertain", "rejected"].includes(operation.status)) {
        toast.error(
          translateError(
            operation.last_error || t("vista.publishFailedToast"),
          ),
        );
      }
    }
  }, [q.data?.operations, t, translateError]);

  async function action(path: string) {
    setBusy(true);
    setError("");
    try {
      const result = await api.request<{
        data: { status: string; id: number; last_error?: string | null };
        completed?: boolean;
        queued?: boolean;
        message?: string;
      }>(path, { method: "POST", body: "{}" });
      if (result.completed || result.data.status === "completed") {
        toast.success(result.message || t("vista.publishedToast", { id: result.data.id }));
      } else if (["uncertain", "rejected"].includes(result.data.status)) {
        toast.error(translateError(result.message || result.data.last_error || t("vista.publishFailedToast")));
      } else {
        toast.info(result.message || t("vista.queuedToast"));
      }
      q.reload();
      refresh();
    } catch (e) {
      setError(
        translateError(
          e instanceof Error ? e.message : t("vista.actionFailed"),
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  const begin = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const m = await api.request<VistaMetadata>(
        "/integrations/vista/metadata",
      );
      if (m.data.schema_version !== 4)
        throw new Error(t("vista.schemaVersionError"));
      setMeta(m);
      setValues(initialVistaValues(product, pub?.mapping));
      setQuantity(0);
      setStep(0);
      setPanel("product");
      setKey(crypto.randomUUID());
      setOpen(true);
    } catch (e) {
      setError(
        translateError(
          e instanceof Error ? e.message : t("vista.cannotLoadCategories"),
        ),
      );
    } finally {
      setBusy(false);
    }
  }, [product, pub?.mapping, t, translateError]);


  useEffect(() => {
    if (
      editor &&
      q.data &&
      ["connected", "syncing"].includes(
        c.data?.data.connection?.status ?? "",
      ) &&
      can &&
      !pending &&
      !initialized.current
    ) {
      initialized.current = true;
      void begin();
    }
  }, [editor, q.data, c.data, can, pending, begin]);


  const refreshDesk = () => { c.reload(); q.reload(); refresh(); };
  if (!c.data?.data.enabled)
    return editor ? (
      <VistaPublishDesk productId={product.id} refresh={refreshDesk} busy={c.loading}>
        <p role={c.error ? "alert" : "status"}>
          {c.error || (c.loading ? t("common.loading") : t("vista.connectFirst"))}
        </p>
      </VistaPublishDesk>
    ) : null;

  const connection = c.data.data.connection;
  const publishDisabled =
    busy || !can || pending || !connection || !["connected", "syncing"].includes(connection.status) ||
    product.status !== "active" || product.currency !== "EUR" ||
    (contact && step !== 2) ||
    !!product.images?.some(i => i.scan_status === "pending" && !i.archived_at) ||
    !values.product_type || !values.category_id || quantityForPublication > product.balance.available;

  const common = (section: "basic" | "pricing" | "listing") => (
    <VistaCommonSections section={section} fields={meta?.data.common_fields ?? []}
      render={fields => <VistaFields fields={fields} values={values} onChange={setValues} />} />
  );
  const photos = (
    <VistaImagePicker label={t("ops.vista.photos")} value={values.gallery_image_ids}
      onChange={v => setValues({ ...values, gallery_image_ids: v })} />
  );
  const quantityControl = allocatedTotal === null ? (
    <div>
      <Label htmlFor="vista-quantity">{t("vista.quantityLabel")}</Label>
      <Input id="vista-quantity" type="number" required min={0} max={product.balance.available}
        value={quantity} onChange={e => setQuantity(Number(e.target.value))} />
    </div>
  ) : (
    <div>
      <Label htmlFor="vista-total-stock">{t("vista.totalStockAutomatic")}</Label>
      <Input id="vista-total-stock" readOnly value={allocatedTotal} aria-describedby="vista-total-stock-help" />
      <p id="vista-total-stock-help">{t("vista.totalStockAutomaticHelp")}</p>
    </div>
  );

  const contents = (
    <Card id="vista-publication">
      <CardHeader>
        <CardTitle>{t("vista.publishTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {(error || q.error || resourceError) && (
          <p role="alert" className="text-destructive">
            {translateError(error || q.error || resourceError || "")}
          </p>
        )}
        {!c.data.data.connection ||
        c.data.data.connection.status === "disconnected" ? (
          <Button asChild variant="outline">
            <Link to="/integrations/vista">{t("vista.connectFirst")}</Link>
          </Button>
        ) : (
          <>
            <p>
              {c.data.data.connection.store_name} ·{" "}
              {pub?.remote_id
                ? t("vista.publishedProduct", { id: pub.remote_id })
                : t("vista.notPublished")}{" "}
              ·{" "}
              {pub?.remote_id
                ? pub.visible
                  ? t("vista.visibleInCatalog")
                  : t("vista.notVisibleInCatalog")
                : ""}
            </p>
            <p>
              {t("vista.availableStock", {
                available: product.balance.available,
              })}
            </p>
            {can && (!editor || !open) && (
              <div className="flex gap-2 flex-wrap">
                <Button
                  disabled={
                    busy ||
                    pending ||
                    product.status !== "active" ||
                    product.currency !== "EUR"
                  }
                  onClick={() =>
                    editor
                      ? void begin()
                      : navigate(`/products/${product.id}/vista`)
                  }
                >
                  {pub?.remote_id
                    ? t("vista.updateOrAllocate")
                    : t("vista.uploadToVista")}
                </Button>
                {pub?.remote_id && (
                  <Button
                    variant="outline"
                    disabled={busy || pending}
                    onClick={() =>
                      void action("/products/" + product.id + "/vista/refresh")
                    }
                  >
                    {t("vista.refreshPublication")}
                  </Button>
                )}
              </div>
            )}
            {product.currency !== "EUR" && <p>{t("vista.currencyWarning")}</p>}
            {q.data?.operations.map((o) => (
              <div key={o.id} className="rounded border p-3 space-y-2">
                <p>
                  {t("vista.operationStatus", {
                    id: o.id,
                    status: t("vista.status." + o.status),
                    quantity: o.allocated_quantity,
                    attempts: o.attempts,
                  })}
                </p>
                {o.last_error && <p>{translateError(o.last_error)}</p>}
                {can && ["pending", "uncertain"].includes(o.status) && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void action(
                          "/integrations/vista/operations/" + o.id + "/retry",
                        )
                      }
                    >
                      {t("vista.retry")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t("vista.cancelConfirm")))
                          void action(
                            "/integrations/vista/operations/" +
                              o.id +
                              "/cancel",
                          );
                      }}
                    >
                      {t("vista.cancelPublication")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
        {editor && open && (
          <section data-vista-editor className="space-y-6 border-t pt-6">
            <h2 className="sr-only">
              {pub?.remote_id
                ? t("vista.updateVistaListing")
                : t("vista.uploadToVista")}
            </h2>
            {meta && (
              <VistaEditorProvider
                product={product}
                values={values}
                meta={meta}
                theme="shop"
                request={api.request}
                imageBase="/api/v1"
                refresh={refresh}
                t={t}
              >
                <form
                  id={publicationFormId}
                  className="space-y-4"
                  onInvalidCapture={(event) => {
                    if (contact || firstInvalid.current || !(event.target instanceof HTMLElement)) return;
                    const section = event.target.closest<HTMLElement>("[data-publication-panel]")?.dataset.publicationPanel as PublicationPanel | undefined;
                    firstInvalid.current = true;
                    if (section && section !== panel) flushSync(() => setPanel(section));
                    window.setTimeout(() => { firstInvalid.current = false; }, 0);
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (publishDisabled) return;
                    setBusy(true);
                    setError("");
                    void api
                      .request<{
                        data: { status: string; id: number; last_error?: string | null };
                        completed?: boolean;
                        queued?: boolean;
                        message?: string;
                      }>("/products/" + product.id + "/vista", {
                        method: "POST",
                        body: JSON.stringify({
                        version: product.version,
                        quantity: quantityForPublication,
                        creation_key: key,
                        expected_version: pub?.remote_version,
                        mapping: publicationValues(meta!, values),
                        }),
                      })
                      .then((result) => {
                        q.reload();
                        refresh();
                        if (result.completed || result.data.status === "completed") {
                          toast.success(result.message || t("vista.publishedToast", { id: result.data.id }));
                          setOpen(false);
                          navigate(`/products/${product.id}`);
                          return;
                        }
                        if (["uncertain", "rejected"].includes(result.data.status)) {
                          toast.error(translateError(result.message || result.data.last_error || t("vista.publishFailedToast")));
                          return;
                        }
                        toast.info(result.message || t("vista.queuedToast"));
                        setOpen(false);
                        navigate(`/products/${product.id}`);
                      })
                      .catch((e) => {
                        const message = translateError(e instanceof Error ? e.message : t("vista.publishFailedToast"));
                        setError(message);
                        toast.error(message);
                      })
                      .finally(() => setBusy(false));
                  }}
                >
                  <div className="crm-vista-publish-meta">
                    <div><span>{labels.connection}</span><strong>{connection?.store_name || t("vista.notConnected")}</strong></div>
                    <div><span>{labels.product}</span><strong>{product.sku} · {product.name}</strong></div>
                    <Choice
                      label={t("vista.categoryLabel")}
                      value={String(values.category_id ?? "")}
                      options={meta.data.categories.filter(c => c.parent_id === null && c.product_type).map(c => [String(c.id), c.name])}
                      onChange={(v) => { setValues(selectVistaCategory(values, v, meta)); setStep(0); setPanel("product"); }}
                    />
                  </div>
                  {contact ? <>
                    <p>{t("vista.productType", { type: String(values.product_type ?? "").replace(/_/g, " ") })}</p>
                    {step === 0 && <VistaContactCategory values={values} onChange={setValues} />}
                    <VistaStepNavigation step={step} onChange={setStep} showActions={false} />
                    {step === 0 && <>
                      {common("basic")}
                      {common("pricing")}
                      {quantityControl}
                      {photos}
                    </>}
                    <VistaFields fields={visibleCategoryFields.filter(f => vistaStepForField(f.key) === step)} values={values} onChange={setValues} />
                    {step === 0 && common("listing")}
                  </> : <>
                    <nav className="crm-vista-publish-tabs" aria-label={labels.sections}>
                      {publicationPanels.map(tab => <button key={tab} type="button" aria-pressed={panel === tab}
                        onClick={() => setPanel(tab)}>{tab === "product" ? (language === "it" ? "Prodotto" : "Product") : labels[tab]}</button>)}
                    </nav>
                    <div data-publication-panel="product" hidden={panel !== "product"}>
                      <p>{t("vista.productType", { type: String(values.product_type ?? "").replace(/_/g, " ") })}</p>
                      {common("basic")}{common("pricing")}{common("listing")}
                    </div>
                    <div data-publication-panel="attributes" hidden={panel !== "attributes"}>
                      {vistaSubcategories(meta, values.category_id).length > 0 && <Choice
                        label={t("vista.subcategoryLabel")} value={String(values.sub_category_id ?? "")}
                        options={vistaSubcategories(meta, values.category_id)}
                        onChange={v => setValues({ ...values, sub_category_id: v ? Number(v) : undefined })}
                      />}
                      <VistaFields fields={visibleCategoryFields.filter(f => f.key === "variants")} values={values} onChange={setValues} />
                      <VistaFields fields={visibleCategoryFields.filter(f => f.key !== "variants")} values={values} onChange={setValues} />
                    </div>
                    <div data-publication-panel="photos" hidden={panel !== "photos"}>{photos}</div>
                    <div data-publication-panel="allocation" hidden={panel !== "allocation"}>
                      <VistaAllocationTable product={product} hasListing={!!pub?.remote_id}>{quantityControl}</VistaAllocationTable>
                    </div>
                  </>}
                  <VistaPublishSummary values={values} product={product} quantity={quantityForPublication}
                    category={meta.data.categories.find(category => category.id === Number(values.category_id))?.name} />
                  {allocatedTotal !== null && allocatedTotal > product.balance.available && (
                    <p role="alert" className="text-destructive">
                      {t("vista.totalStockExceedsAvailable", { available: product.balance.available })}
                    </p>
                  )}
                  {contact && step < 2 && (
                    <VistaStepNavigation
                      step={step}
                      onChange={setStep}
                      showProgress={false}
                    />
                  )}
                  {error && (
                    <p role="alert" className="text-destructive">
                      {translateError(error)}
                    </p>
                  )}
                </form>
              </VistaEditorProvider>
            )}
            <p>{meta?.data.publication_policy}</p>
            <p>{t("vista.reviewListing")}</p>
          </section>
        )}
      </CardContent>
    </Card>
  );
  return editor ? <VistaPublishDesk productId={product.id} refresh={refreshDesk}
    busy={busy || c.loading || q.loading || resourceBusy} publish={open ? { disabled: publishDisabled, submitting: busy } : undefined}>
    {contents}
  </VistaPublishDesk> : contents;
}
