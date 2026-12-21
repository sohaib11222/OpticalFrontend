import { useState, type FormEvent } from "react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { Product } from "../../../../contracts/commerce";
import { Field, money, pageUrl, type Supplier } from "./procurement-workbench-shared";
import { InventoryActions } from "./InventoryOperationsFrame";
import "./procurement-suppliers.css";

const kinds = ["supplier", "laboratory", "carrier"] as const;
type Price = { id: number; product_id: number; supplier_sku?: string | null; cost_minor: number; price_decimals: number; currency?: string; active: boolean; valid_from?: string | null; valid_until?: string | null; product: Pick<Product, "name" | "sku"> | null };
const emptyPrice = { product_id: "", supplier_sku: "", cost: "", active: true };

export default function Suppliers() {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const canWrite = Boolean(user?.permissions.includes("suppliers.write"));
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const [selected, setSelected] = useState<Supplier | null>(null);
  const r = useApiResource<Page<Supplier>>(pageUrl("/suppliers", { search, ...(kind && { kind }), ...(active && { active }), page: String(page) }));
  const save = async (values: Record<string, unknown>) => {
    const current = editing !== "new" ? editing : null;
    await api.request("/suppliers" + (current ? "/" + current.id : ""), { method: current ? "PATCH" : "POST", body: JSON.stringify(values) });
    toast.success(t("inventoryOps.supplierSaved"));
    setEditing(null);
    r.reload();
  };
  return <div className="crm-suppliers">
    <section className="crm-supplier-pane" aria-labelledby="supplier-directory">
      <h2 className="crm-supplier-band" id="supplier-directory">{t("inventoryOps.supplierDirectory")}</h2>
      <div className="crm-supplier-content">
        <div className="crm-supplier-filters">
          <label>{t("inventoryOps.searchSuppliers")}<Input maxLength={100} placeholder={t("inventoryOps.searchSuppliersPlaceholder")} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></label>
          <label>{t("inventoryOps.type")}<select aria-label={t("inventoryOps.type")} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}><option value="">{t("common.all")}</option>{kinds.map((k) => <option key={k} value={k}>{t("inventoryOps.supplierType." + k)}</option>)}</select></label>
          <label>{t("inventoryOps.status")}<select aria-label={t("inventoryOps.status")} value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }}><option value="">{t("common.all")}</option><option value="1">{t("inventoryOps.active")}</option><option value="0">{t("inventoryOps.inactive")}</option></select></label>
        </div>
        {r.error && <p role="alert">{translateError(r.error)}</p>}
        <Table aria-busy={r.loading}><TableHeader><TableRow>{["code", "company", "type", "contact", "phone", "terms", "status"].map((key) => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}<TableHead>{t("common.actions")}</TableHead></TableRow></TableHeader>
          <TableBody>{r.data?.data.map((s) => <TableRow key={s.id}>
            <TableCell>{s.code}</TableCell><TableCell><strong>{s.name}</strong></TableCell><TableCell>{t("inventoryOps.supplierType." + s.kind)}</TableCell><TableCell>{s.contact_name || s.email || "-"}</TableCell><TableCell>{s.phone || "-"}</TableCell><TableCell>{s.payment_terms || "-"}</TableCell><TableCell><span data-active={s.active} className="crm-supplier-status">{t(s.active ? "inventoryOps.active" : "inventoryOps.inactive")}</span></TableCell>
            <TableCell><div className="crm-supplier-buttons"><Button size="sm" variant="outline" onClick={() => setSelected(s)}>{t("inventoryOps.priceList")}</Button>{canWrite && <Button size="sm" variant="outline" onClick={() => setEditing(s)}>{t("inventoryOps.edit")}</Button>}</div></TableCell>
          </TableRow>)}</TableBody></Table>
        {!r.loading && !r.error && !r.data?.data.length && <p role="status">{t("common.noResults")}</p>}
        <div className="crm-supplier-pagination">
          <Button size="sm" variant="outline" disabled={r.loading || page === 1} onClick={() => setPage((p) => p - 1)}>{t("common.previous")}</Button>
          <span aria-live="polite">{r.data?.current_page ?? page} / {r.data?.last_page ?? 1}</span>
          <Button size="sm" variant="outline" disabled={r.loading || page >= (r.data?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>{t("common.next")}</Button>
        </div>
      </div>
    </section>
    <InventoryActions><div className="crm-supplier-rail">
      {canWrite && <Button size="sm" onClick={() => setEditing("new")}>{t("inventoryOps.addSupplier")}</Button>}
      <Button size="sm" variant="outline" onClick={r.reload}>{t("common.refresh")}</Button>
    </div></InventoryActions>
    {canWrite && editing && <SupplierDialog supplier={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={save} />}
    {selected && <PriceListDialog supplier={selected} canWrite={canWrite} onClose={() => setSelected(null)} />}
  </div>;
}

function SupplierDialog({ supplier, onClose, onSave }: { supplier?: Supplier; onClose: () => void; onSave: (values: Record<string, unknown>) => Promise<void> }) {
  const { t, translateError } = useTranslation();
  const [values, setValues] = useState({ code: supplier?.code ?? "", name: supplier?.name ?? "", kind: supplier?.kind ?? "supplier", contact_name: supplier?.contact_name ?? "", email: supplier?.email ?? "", phone: supplier?.phone ?? "", payment_terms: supplier?.payment_terms ?? "", active: supplier?.active ?? true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (key: keyof typeof values, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { await onSave({ ...values, ...(supplier ? { version: supplier.version } : {}) }); }
    catch (e) { setError(e instanceof Error ? translateError(e.message) : t("inventoryOps.supplierSaveFailed")); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}><DialogContent className="crm-supplier-dialog max-w-2xl">
    <DialogHeader><DialogTitle>{t(supplier ? "inventoryOps.editSupplier" : "inventoryOps.newSupplier")}</DialogTitle><DialogDescription>{t("inventoryOps.supplierDialogDescription")}</DialogDescription></DialogHeader>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="crm-supplier-form">
        {(["code", "name", "contact_name", "email", "phone", "payment_terms"] as const).map((key, i) => <Field key={key} label={t("inventoryOps." + ["code", "companyName", "contactName", "email", "phone", "paymentTerms"][i])} value={values[key]} onChange={(value) => change(key, value)} />)}
        <label>{t("inventoryOps.type")}<select aria-label={t("inventoryOps.type")} value={values.kind} onChange={(event) => change("kind", event.target.value)}>{kinds.map((value) => <option value={value} key={value}>{t("inventoryOps.supplierType." + value)}</option>)}</select></label>
        <label className="crm-supplier-check"><input type="checkbox" checked={values.active} onChange={(event) => change("active", event.target.checked)} /> {t("inventoryOps.active")}</label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="crm-supplier-buttons justify-end"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t("inventoryOps.cancel")}</Button><Button type="submit" disabled={busy || !values.code.trim() || !values.name.trim()}>{t("inventoryOps.saveSupplier")}</Button></div>
    </form>
  </DialogContent></Dialog>;
}

function PriceListDialog({ supplier, canWrite, onClose }: { supplier: Supplier; canWrite: boolean; onClose: () => void }) {
  const { t, translateError, language } = useTranslation();
  const { user } = useSession();
  const canSelectProduct = canWrite && Boolean(user?.permissions.includes("products.read"));
  const [page, setPage] = useState(1);
  const path = "/suppliers/" + supplier.id + "/price-list";
  const r = useApiResource<Page<Price>>(pageUrl(path, { page: String(page) }));
  const products = useApiResource<Page<Product>>(canSelectProduct ? pageUrl("/products", { status: "active", per_page: "100" }) : null);
  const [line, setLine] = useState(emptyPrice);
  const [editing, setEditing] = useState<Price | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!canWrite || (!editing && !canSelectProduct) || busy) return;
    setBusy(true); setError("");
    try {
      await api.request(path + (editing ? "/" + editing.id : ""), { method: editing ? "PATCH" : "POST", body: JSON.stringify({ product_id: Number(line.product_id), supplier_sku: line.supplier_sku || null, cost: line.cost, active: line.active, ...(editing && { valid_from: editing.valid_from ?? null, valid_until: editing.valid_until ?? null }) }) });
      setLine(emptyPrice); setEditing(null); r.reload(); toast.success(t("inventoryOps.priceListSaved"));
    } catch (e) { setError(e instanceof Error ? translateError(e.message) : t("inventoryOps.priceListSaveFailed")); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}><DialogContent className="crm-supplier-dialog max-h-[90vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>{t("inventoryOps.priceListFor", { supplier: supplier.name })}</DialogTitle><DialogDescription>{t("inventoryOps.priceListDescription")}</DialogDescription></DialogHeader>
    {r.error && <p role="alert">{translateError(r.error)}</p>}
    <Table aria-busy={r.loading}><TableHeader><TableRow>{["product", "supplierSku", "netCost", "status"].map((key) => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}{canWrite && <TableHead>{t("common.actions")}</TableHead>}</TableRow></TableHeader>
      <TableBody>{r.data?.data.map((item) => <TableRow key={item.id}><TableCell>{item.product?.name ?? item.product_id}<p>{item.product?.sku}</p></TableCell><TableCell>{item.supplier_sku || "-"}</TableCell><TableCell className="text-end">{money(item.cost_minor, item.price_decimals, language, item.currency)}</TableCell><TableCell>{t(item.active ? "inventoryOps.active" : "inventoryOps.inactive")}</TableCell>
        {canWrite && <TableCell><Button size="sm" variant="outline" onClick={() => { setError(""); setEditing(item); setLine({ product_id: String(item.product_id), supplier_sku: item.supplier_sku ?? "", cost: (item.cost_minor / 10 ** item.price_decimals).toFixed(item.price_decimals), active: item.active }); }}>{t("inventoryOps.edit")}</Button></TableCell>}
      </TableRow>)}</TableBody></Table>
    <div className="crm-supplier-pagination"><Button size="sm" variant="outline" disabled={r.loading || page === 1} onClick={() => setPage((p) => p - 1)}>{t("common.previous")}</Button><span>{r.data?.current_page ?? page} / {r.data?.last_page ?? 1}</span><Button size="sm" variant="outline" disabled={r.loading || page >= (r.data?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>{t("common.next")}</Button></div>
    {canWrite && (canSelectProduct || editing) && <form onSubmit={save}><fieldset disabled={busy} className="crm-supplier-form">
      <div><Label htmlFor="supplier-price-product">{t("inventoryOps.product")}</Label>{editing ? <Input id="supplier-price-product" readOnly value={editing.product?.name ?? String(editing.product_id)} /> : <select id="supplier-price-product" value={line.product_id} onChange={(event) => setLine((current) => ({ ...current, product_id: event.target.value }))}><option value="">{t("inventoryOps.selectProduct")}</option>{products.data?.data.map((p) => <option value={p.id} key={p.id}>{p.name} / {p.sku}</option>)}</select>}</div>
      <Field label={t("inventoryOps.supplierSku")} value={line.supplier_sku} onChange={(supplier_sku) => setLine((current) => ({ ...current, supplier_sku }))} />
      <Field label={t("inventoryOps.netCost")} value={line.cost} onChange={(cost) => setLine((current) => ({ ...current, cost }))} />
      <label className="crm-supplier-check"><input type="checkbox" checked={line.active} onChange={(event) => setLine((current) => ({ ...current, active: event.target.checked }))} />{t("inventoryOps.active")}</label>
    </fieldset>{products.error && !editing && <p role="alert">{translateError(products.error)}</p>}{error && <p role="alert">{error}</p>}
    <div className="crm-supplier-buttons justify-end">{editing && <Button type="button" variant="outline" onClick={() => { setEditing(null); setLine(emptyPrice); setError(""); }}>{t("inventoryOps.cancel")}</Button>}<Button type="submit" disabled={busy || !line.product_id || !line.cost.trim()}>{t("inventoryOps.addOrUpdatePrice")}</Button></div></form>}
  </DialogContent></Dialog>;
}
