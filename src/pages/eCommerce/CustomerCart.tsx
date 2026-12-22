import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createDraftSaveGate, type RegisterDraftSave } from "@/lib/customer-draft-save";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { Link } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useT, useTranslation, type TranslateFn } from "@/i18n";
import { amount, type Order, type Product } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";

type Slot = "frame" | "lens_od" | "lens_os" | "laboratory" | "additional";
type Line = {
  line_type: "product" | "service";
  slot: Slot;
  product_id?: number;
  name: string;
  sku?: string;
  price_minor?: number;
  unit_price: string;
  service_code: string;
  quantity: number;
};
type CartValues = { intended_uses: string[]; discount_percent: string; notes: string; items: Line[] };
const EMPTY_LINES: Line[] = [];
const EMPTY_USES: string[] = [];
const uses = ["distance", "near", "intermediate", "progressive", "occupational", "sunwear", "contact_lenses", "repair", "other"] as const;
const slots: Slot[] = ["frame", "lens_od", "lens_os", "laboratory", "additional"];
const defaultServices = ["MOUNTING", "TINTING", "DRILLING", "GROOVING", "POLISHING", "SHAPING", "REPAIR", "CUSTOM"] as const;
type OpticalService = { id: number; code: string; name: string; category: "laboratory" | "additional"; price_minor: number; currency: string; price_decimals: number; active: boolean; version: number };

function minorFromText(value: string, decimals: number) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 10 ** decimals) : 0;
}

export default function CustomerCart({ customerId, customerName, onCompleted, onEditingChange, registerSaveAndLeave }: { customerId: number; customerName: string; onCompleted?: () => void; onEditingChange?: (editing: boolean) => void; registerSaveAndLeave?: RegisterDraftSave }) {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [catalogSlot, setCatalogSlot] = useState<Slot>("frame");
  const configuredServices = useApiResource<{ data: OpticalService[] }>("/optical-services?active=1");
  const f = useForm<CartValues>({ defaultValues: { intended_uses: [], discount_percent: "0", notes: "", items: [] } });
  const list = useFieldArray({ control: f.control, name: "items" });
  const watched = useWatch({ control: f.control, name: "items" }) ?? EMPTY_LINES;
  const intendedUses = useWatch({ control: f.control, name: "intended_uses" }) ?? EMPTY_USES;
  const discount = useWatch({ control: f.control, name: "discount_percent" }) ?? "0";
  const decimals = watched.find((item) => item.price_minor !== undefined)?.price_minor !== undefined ? 2 : 2;
  const currency = user?.shop?.currency ?? "EUR";
  const subtotal = useMemo(() => watched.reduce((sum, item) => sum + (item.line_type === "product" ? (item.price_minor ?? 0) : minorFromText(item.unit_price, decimals)) * Math.max(0, Number(item.quantity) || 0), 0), [watched, decimals]);
  const discountMinor = Math.round(subtotal * Math.min(100, Math.max(0, Number(discount) || 0)) / 100);
  const canWrite = !!user?.permissions.includes("orders.write") && !!user.permissions.includes("orders.create");

  const formRef = useRef<HTMLFormElement>(null);
  const [creationKey] = useState(() => crypto.randomUUID());
  const [saveGate] = useState(createDraftSaveGate);
  const unsaved = canWrite && !order && f.formState.isDirty;
  useEffect(() => { onEditingChange?.(unsaved); }, [onEditingChange, unsaved]);
  const saveQuotation = () => saveGate(async () => {
    if (!canWrite || order) return false;
    setError("");
    if (formRef.current && !formRef.current.checkValidity()) {
      const invalid = formRef.current.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid");
      setError(invalid?.validationMessage || t("cart.saveFailed"));
      return false;
    }
    let saved = false;
    await f.handleSubmit(async (values) => {
    if (!values.items.length) { setError(t("cart.empty")); return; }
    try {
      const response = await api.request<{ data: Order }>("/orders", {
        method: "POST",
        body: JSON.stringify({
          customer_id: customerId,
          intended_uses: values.intended_uses,
          discount_percent: values.discount_percent || "0",
          notes: values.notes || null,
          creation_key: creationKey,
          items: values.items.map((line) => line.line_type === "product"
            ? { line_type: "product", slot: line.slot, product_id: line.product_id, quantity: Number(line.quantity) }
            : { line_type: "service", slot: line.slot, service_code: line.service_code || null, name: line.name, unit_price: line.unit_price, quantity: Number(line.quantity) }),
        }),
      });
      saved = true;
      setOrder(response.data);
    } catch (reason) {
      setError(reason instanceof Error ? translateError(reason.message) : t("cart.saveFailed"));
    }
    }, () => setError(t("cart.saveFailed")))();
    return saved;
  });
  const latestSave = useRef(saveQuotation);
  latestSave.current = saveQuotation;
  useEffect(() => {
    if (!registerSaveAndLeave || !canWrite || order) return;
    registerSaveAndLeave(() => latestSave.current());
    return () => registerSaveAndLeave(null);
  }, [registerSaveAndLeave, canWrite, order]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveQuotation();
  };

  if (!canWrite) return <p className="text-muted-foreground">{t("cart.noPermission")}</p>;
  if (order) return <Checkout order={order} customerName={customerName} onCompleted={onCompleted} />;

  return <form ref={formRef} className="space-y-5" onSubmit={submit}>
    <Card>
      <CardHeader>
        <div><CardTitle>{t("cart.title")}</CardTitle><p className="text-sm text-muted-foreground">{t("cart.subtitle", { customer: customerName })}</p></div>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <section className="space-y-2"><Label>{t("cart.intendedUse")}</Label><div className="flex flex-wrap gap-2">
          {uses.map((value) => { const active = intendedUses.includes(value); return <Button key={value} type="button" size="sm" variant={active ? "default" : "outline"} onClick={() => { const current = f.getValues("intended_uses") ?? []; f.setValue("intended_uses", active ? current.filter((entry) => entry !== value) : [...current, value], { shouldDirty: true }); }}>{t(`cart.use.${value}`)}</Button>; })}
        </div></section>
        <ProductFinder slot={catalogSlot} setSlot={setCatalogSlot} selected={watched.filter((line) => line.line_type === "product").map((line) => line.product_id)} onAdd={(product) => list.append({ line_type: "product", slot: catalogSlot, product_id: product.id, name: product.name, sku: product.sku, price_minor: product.price_minor, unit_price: "", service_code: "", quantity: 1 })} />
        <ServiceAdder configured={configuredServices.data?.data ?? []} onAdd={(code, name, unitPrice, category) => list.append({ line_type: "service", slot: category === "laboratory" ? "laboratory" : "additional", name, service_code: code, unit_price: unitPrice, quantity: 1 })} />
        <CartTable fields={list.fields} values={watched} control={f} remove={list.remove} currency={currency} decimals={decimals} />
        <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[1fr_12rem]">
          <div><Label htmlFor="cart-notes">{t("cart.notes")}</Label><Textarea id="cart-notes" className="mt-1" rows={3} maxLength={5000} {...f.register("notes")} /></div>
          <div className="space-y-2"><Label htmlFor="cart-discount">{t("cart.discount")}</Label><Input id="cart-discount" type="number" min="0" max="100" step="0.01" {...f.register("discount_percent")} /><p className="text-sm">{t("cart.subtotal")}: <b>{amount(subtotal, currency, decimals)}</b></p><p className="text-sm">{t("cart.discount")}: <b>−{amount(discountMinor, currency, decimals)}</b></p><p className="text-base font-semibold">{t("cart.total")}: {amount(subtotal - discountMinor, currency, decimals)}</p></div>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={f.formState.isSubmitting}>{f.formState.isSubmitting ? t("common.saving") : t("cart.saveQuotation")}</Button></div>
      </CardContent>
    </Card>
  </form>;
}

function ProductFinder({ slot, setSlot, selected, onAdd }: { slot: Slot; setSlot: (slot: Slot) => void; selected: Array<number | undefined>; onAdd: (product: Product) => void }) {
  const t = useT();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const products = useApiResource<Page<Product>>("/products?" + new URLSearchParams({ search, status: "active", per_page: "10" }));
  return <section className="space-y-3 rounded-lg border p-4"><div className="space-y-2"><Label>{t("cart.addTo")}</Label><div className="flex flex-wrap gap-2">{slots.map((value) => <Button key={value} type="button" size="sm" variant={open && slot === value ? "default" : "outline"} aria-pressed={open && slot === value} onClick={() => { setSlot(value); setOpen(true); }}>{slotLabel(t, value)}</Button>)}</div></div>
    {open && <div className="space-y-3 rounded-md border bg-muted/10 p-3"><div className="flex flex-wrap items-end gap-3"><div className="min-w-56 flex-1"><Label htmlFor="cart-product-search">{t("cart.searchInventory")}</Label><Input id="cart-product-search" className="mt-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("cart.searchPlaceholder")} /></div><Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>{t("common.close")}</Button></div>
      {products.loading && <CrmLoading label={t("cart.searching")} announcementOnly={!products.data?.data.length} />}<div className="max-h-72 overflow-auto rounded-md border"><Table><TableHeader><TableRow><TableHead>{t("cart.skuProduct")}</TableHead><TableHead>{t("cart.brandSupplier")}</TableHead><TableHead>{t("cart.onHand")}</TableHead><TableHead>{t("cart.reserved")}</TableHead><TableHead>{t("cart.availableLabel")}</TableHead><TableHead>{t("cart.unitPrice")}</TableHead><TableHead /></TableRow></TableHeader><TableBody aria-busy={products.loading}>{products.loading && !products.data?.data.length && <CrmLoadingRows columns={7} rows={5} />}{products.data?.data.map((product) => <TableRow key={product.id}><TableCell className="min-w-48"><p className="font-medium">{product.name}</p><p className="text-xs text-muted-foreground">{product.sku}</p></TableCell><TableCell>{[product.brand, product.supplier?.name].filter(Boolean).join(" · ") || "—"}</TableCell><TableCell>{product.balance.on_hand}</TableCell><TableCell>{product.balance.reserved}</TableCell><TableCell>{product.balance.available}</TableCell><TableCell className="whitespace-nowrap">{amount(product.price_minor, product.currency, product.price_decimals)}</TableCell><TableCell><Button type="button" size="sm" variant="outline" disabled={selected.includes(product.id) && !["lens_od", "lens_os"].includes(slot)} onClick={() => onAdd(product)}>{t("cart.add")}</Button></TableCell></TableRow>)}</TableBody></Table></div>
    </div>}
  </section>;
}

function ServiceAdder({ configured, onAdd }: { configured: OpticalService[]; onAdd: (code: string, name: string, unitPrice: string, category: "laboratory" | "additional") => void }) {
  const t = useT();
  const [code, setCode] = useState("MOUNTING");
  const choices = [...defaultServices.filter((serviceCode) => !configured.some((service) => service.code === serviceCode)).map((serviceCode) => ({ code: serviceCode, name: t(`cart.service.${serviceCode.toLowerCase()}`), unitPrice: "0.00", category: serviceCode === "MOUNTING" ? "laboratory" as const : "additional" as const })), ...configured.map((service) => ({ code: service.code, name: service.name, unitPrice: String(service.price_minor / 10 ** service.price_decimals), category: service.category }))];
  const selected = choices.find((service) => service.code === code) ?? choices[0];
  return <div className="flex flex-wrap items-end gap-3 rounded-lg border border-dashed p-4"><div><Label htmlFor="cart-service">{t("cart.service")}</Label><select id="cart-service" className="mt-1 h-9 min-w-52 rounded-md border bg-background px-3 text-sm" value={code} onChange={(event) => setCode(event.target.value)}>{choices.map((service) => <option key={service.code} value={service.code}>{service.name}{service.unitPrice !== "0.00" ? ` · ${service.unitPrice}` : ""}</option>)}</select></div><Button type="button" variant="outline" onClick={() => onAdd(selected.code, selected.name, selected.unitPrice, selected.category)}>{t("cart.addService")}</Button><Link className="pb-2 text-sm underline text-muted-foreground" to="/laboratory#service-catalogue">{t("cart.configureServices")}</Link></div>;
}

function CartTable({ fields, values, control, remove, currency, decimals }: { fields: Array<{ id: string }>; values: Line[]; control: ReturnType<typeof useForm<CartValues>>; remove: (index: number) => void; currency: string; decimals: number }) {
  const t = useT();
  return <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>{t("cart.item")}</TableHead><TableHead>{t("cart.destination")}</TableHead><TableHead>{t("cart.quantity")}</TableHead><TableHead>{t("cart.unitPrice")}</TableHead><TableHead>{t("cart.total")}</TableHead><TableHead /></TableRow></TableHeader><TableBody>{fields.map((field, index) => { const line = values[index]; if (!line) return null; const unit = line.line_type === "product" ? line.price_minor ?? 0 : minorFromText(line.unit_price, decimals); return <TableRow key={field.id}><TableCell className="min-w-48"><p className="font-medium">{line.name}</p>{line.line_type === "product" ? <p className="text-xs text-muted-foreground">{line.sku}</p> : <><Input className="mt-1" aria-label={t("cart.serviceName")} {...control.register(`items.${index}.name` as const)} /><Input className="mt-1" aria-label={t("cart.serviceCode")} placeholder={t("cart.serviceCode")} {...control.register(`items.${index}.service_code` as const)} /></>}</TableCell><TableCell><select className="h-9 min-w-36 rounded-md border bg-background px-2 text-sm" {...control.register(`items.${index}.slot` as const)}>{slots.map((value) => <option key={value} value={value}>{slotLabel(t, value)}</option>)}</select></TableCell><TableCell><Input className="w-20" type="number" min="1" max="1000000" {...control.register(`items.${index}.quantity` as const, { valueAsNumber: true })} /></TableCell><TableCell>{line.line_type === "product" ? amount(unit, currency, decimals) : <Input className="w-28" type="number" min="0" step="0.01" {...control.register(`items.${index}.unit_price` as const)} />}</TableCell><TableCell className="whitespace-nowrap">{amount(unit * Math.max(0, Number(line.quantity) || 0), currency, decimals)}</TableCell><TableCell><Button type="button" size="sm" variant="ghost" onClick={() => remove(index)}>{t("cart.remove")}</Button></TableCell></TableRow>; })}</TableBody></Table>{!fields.length && <p className="py-4 text-sm text-muted-foreground">{t("cart.emptyHint")}</p>}</div>;
}

function Checkout({ order, customerName, onCompleted }: { order: Order; customerName: string; onCompleted?: () => void }) {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const [deposit, setDeposit] = useState(""); const [method, setMethod] = useState("card"); const [dueOn, setDueOn] = useState(() => new Date().toISOString().slice(0, 10)); const [error, setError] = useState(""); const [complete, setComplete] = useState(false);
  const currency = order.currency ?? user?.shop?.currency ?? "EUR";
  const submit = async () => { setError(""); try { await api.post("/orders/" + order.id + "/checkout", { version: order.version, order_creation_key: crypto.randomUUID(), receivable_creation_key: crypto.randomUUID(), reference: "Order " + order.number, due_on: dueOn, ...(deposit ? { deposit, deposit_method: method, deposit_paid_on: new Date().toISOString().slice(0, 10), deposit_creation_key: crypto.randomUUID() } : {}) }); setComplete(true); onCompleted?.(); } catch (reason) { setError(reason instanceof Error ? translateError(reason.message) : t("cart.saveFailed")); } };
  if (complete) return <Card><CardHeader><CardTitle>{t("cart.saleConfirmed")}</CardTitle></CardHeader><CardContent className="space-y-3"><p>{t("cart.saleConfirmedText", { number: order.number })}</p><div className="flex gap-2"><Button asChild><Link to={'/orders/' + order.id}>{t("cart.openOrder")}</Link></Button><Button variant="outline" asChild><Link to={'/orders/' + order.id + '/print'}>{t("cart.printQuotation")}</Link></Button></div></CardContent></Card>;
  return <Card><CardHeader><CardTitle>{t("cart.confirmSale", { number: order.number })}</CardTitle><p className="text-sm text-muted-foreground">{t("cart.confirmSaleText", { customer: customerName, total: amount(order.total_minor, currency, order.price_decimals) })}</p></CardHeader><CardContent className="grid gap-4 md:grid-cols-3"><div><Label htmlFor="cart-deposit">{t("cart.deposit")}</Label><Input id="cart-deposit" className="mt-1" type="number" min="0" step="0.01" value={deposit} onChange={(event) => setDeposit(event.target.value)} /></div><div><Label htmlFor="cart-method">{t("cart.depositMethod")}</Label><select id="cart-method" className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm" value={method} onChange={(event) => setMethod(event.target.value)}>{["cash", "card", "bank_transfer", "other"].map((value) => <option key={value} value={value}>{t(`cart.method.${value}`)}</option>)}</select></div><div><Label htmlFor="cart-due">{t("cart.balanceDue")}</Label><Input id="cart-due" className="mt-1" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></div>{error && <p role="alert" className="md:col-span-3 text-sm text-destructive">{error}</p>}<div className="md:col-span-3 flex flex-wrap gap-2"><Button onClick={() => void submit()}>{t("cart.confirmAndCreateJob")}</Button><Button variant="outline" asChild><Link to={'/orders/' + order.id + '/print'}>{t("cart.printQuotation")}</Link></Button><Badge variant="outline">{t("cart.balanceCreated")}</Badge></div></CardContent></Card>;
}

function slotLabel(t: TranslateFn, value: Slot) { return t(`cart.slot.${value}`); }
