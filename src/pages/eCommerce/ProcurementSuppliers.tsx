import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supplierCatalogueUrl } from "./supplier-catalogue";
import { List, Plus, RefreshCw } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { Product } from "../../../../contracts/commerce";
import { Field, money, pageUrl, type Supplier } from "./procurement-workbench-shared";
import { InventoryActions } from "./InventoryOperationsFrame";
import "./procurement-suppliers.css";
import "./procurement-dialog.css";

const kinds = ["supplier", "laboratory", "carrier"] as const;
type Price = { id: number; product_id: number; supplier_sku?: string | null; cost_minor: number; price_decimals: number; currency?: string; active: boolean; valid_from?: string | null; valid_until?: string | null; product: Pick<Product, "name" | "sku"> | null };
const emptyPrice = { product_id: "", supplier_sku: "", cost: "", active: true };

export default function Suppliers() {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const canWrite = Boolean(user?.permissions.includes("suppliers.write"));
  const hasAction = (action: string) => !user?.role?.startsWith("operator_") || user.permissions.includes(action);
  const canCreate = canWrite && hasAction("suppliers.create");
  const canEdit = canWrite && hasAction("suppliers.edit");
  const canSeeCost = !!user?.permissions.includes("financial.cost");
  const canAccounting = !!user?.permissions.includes("financial.accounting");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const [selected, setSelected] = useState<Supplier | null>(null);
  const [editOpen, setEditOpen] = useState(false), [priceOpen, setPriceOpen] = useState(false);
  const [cycle, setCycle] = useState(0);
  const opener = useRef<HTMLButtonElement | null>(null);
  const addButton = useRef<HTMLButtonElement | null>(null);
  function openEditor(supplier: Supplier | "new", trigger: HTMLButtonElement) { opener.current = trigger; setCycle(n => n + 1); setEditing(supplier); setEditOpen(true); }
  function openPrices(supplier: Supplier, trigger: HTMLButtonElement) { opener.current = trigger; setCycle(n => n + 1); setSelected(supplier); setPriceOpen(true); }
  function restoreFocus(event: Event) {
    const trigger = opener.current?.isConnected ? opener.current : addButton.current;
    if (trigger) { event.preventDefault(); trigger.focus(); }
  }
  const r = useApiResource<Page<Supplier>>(pageUrl("/suppliers", { search, ...(kind && { kind }), ...(active && { active }), page: String(page) }));
  const save = async (values: Record<string, unknown>) => {
    const current = editing !== "new" ? editing : null;
    await api.request("/suppliers" + (current ? "/" + current.id : ""), { method: current ? "PATCH" : "POST", body: JSON.stringify(values) });
    toast.success(t("inventoryOps.supplierSaved"));
    setEditOpen(false);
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
        {r.loading && <CrmLoading label={t("common.loading")} announcementOnly={!r.data?.data.length} />}<Table aria-busy={r.loading}><TableHeader><TableRow>{["code", "company", "type", "contact", "phone", ...(canAccounting ? ["terms"] : []), "status"].map((key) => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}<TableHead>{t("common.actions")}</TableHead></TableRow></TableHeader>
          <TableBody>{r.loading && !r.data?.data.length && <CrmLoadingRows columns={canAccounting ? 8 : 7} rows={6} />}{r.data?.data.map((s) => <TableRow key={s.id}>
            <TableCell>{s.code}</TableCell><TableCell><strong>{s.name}</strong></TableCell><TableCell>{t("inventoryOps.supplierType." + s.kind)}</TableCell><TableCell>{s.contact_name || s.email || "-"}</TableCell><TableCell>{s.phone || "-"}</TableCell>{canAccounting && <TableCell>{s.payment_terms || "-"}</TableCell>}<TableCell><span data-active={s.active} className="crm-supplier-status">{t(s.active ? "inventoryOps.active" : "inventoryOps.inactive")}</span></TableCell>
            <TableCell><div className="crm-supplier-buttons">{s.kind === "supplier" && <Button asChild className="crm-inventory-command" size="sm" variant="outline"><Link to={supplierCatalogueUrl(s.id)}>{t("catalogue.title")}</Link></Button>}{canSeeCost && <Button className="crm-inventory-command" size="sm" variant="outline" onClick={e => openPrices(s, e.currentTarget)}><List aria-hidden="true" />{t("inventoryOps.priceList")}</Button>}{canEdit && <Button className="crm-inventory-command" size="sm" variant="outline" onClick={e => openEditor(s, e.currentTarget)}>{t("inventoryOps.edit")}</Button>}</div></TableCell>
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
      {canCreate && <Button ref={addButton} className="crm-inventory-command" size="sm" onClick={e => openEditor("new", e.currentTarget)}><Plus aria-hidden="true" />{t("inventoryOps.addSupplier")}</Button>}
      <Button className="crm-inventory-command" size="sm" variant="outline" onClick={r.reload}><RefreshCw aria-hidden="true" />{t("common.refresh")}</Button>
    </div></InventoryActions>
    {canWrite && editing && <SupplierDialog key={"supplier-" + cycle} canAccounting={canAccounting} open={editOpen} supplier={editing === "new" ? undefined : editing} onClose={() => setEditOpen(false)} onSave={save} onCloseAutoFocus={restoreFocus} />}
    {canSeeCost && selected && <PriceListDialog key={"prices-" + cycle} open={priceOpen} supplier={selected} canCreate={canCreate} canEdit={canEdit} onClose={() => setPriceOpen(false)} onCloseAutoFocus={restoreFocus} />}
  </div>;
}

function SupplierDialog({ open, supplier, canAccounting, onClose, onSave, onCloseAutoFocus }: { open: boolean; canAccounting: boolean; supplier?: Supplier; onClose: () => void; onSave: (values: Record<string, unknown>) => Promise<void>; onCloseAutoFocus: (event: Event) => void }) {
  const { t, translateError } = useTranslation();
  const [values, setValues] = useState({ code: supplier?.code ?? "", name: supplier?.name ?? "", kind: supplier?.kind ?? "supplier", contact_name: supplier?.contact_name ?? "", email: supplier?.email ?? "", phone: supplier?.phone ?? "", payment_terms: supplier?.payment_terms ?? "", active: supplier?.active ?? true });
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (key: keyof typeof values, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current || !values.code.trim() || !values.name.trim()) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const { payment_terms, ...fields } = values;
      await onSave({ ...fields, ...(canAccounting ? { payment_terms } : {}), ...(supplier ? { version: supplier.version } : {}) });
    }
    catch (e) { setError(e instanceof Error ? translateError(e.message) : t("inventoryOps.supplierSaveFailed")); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Dialog open={open} onOpenChange={(next) => !next && !lock.current && onClose()}><DialogContent className="crm-procurement-dialog" onCloseAutoFocus={onCloseAutoFocus}>
    <DialogHeader><DialogTitle>{t(supplier ? "inventoryOps.editSupplier" : "inventoryOps.newSupplier")}</DialogTitle><DialogDescription>{t("inventoryOps.supplierDialogDescription")}</DialogDescription></DialogHeader>
    <form onSubmit={submit}>
      <div className="crm-procurement-dialog-body">
      <fieldset disabled={busy} className="crm-procurement-fields">
        {(["code", "name", "contact_name", "email", "phone", "payment_terms"] as const).map((key, i) => (key !== "payment_terms" || canAccounting) && <Field key={key} label={t("inventoryOps." + ["code", "companyName", "contactName", "email", "phone", "paymentTerms"][i])} value={values[key]} onChange={(value) => change(key, value)} />)}
        <label><span>{t("inventoryOps.type")}</span><select aria-label={t("inventoryOps.type")} value={values.kind} onChange={(event) => change("kind", event.target.value)}>{kinds.map((value) => <option value={value} key={value}>{t("inventoryOps.supplierType." + value)}</option>)}</select></label>
        <div className="crm-procurement-checks"><label><input type="checkbox" checked={values.active} onChange={(event) => change("active", event.target.checked)} /> {t("inventoryOps.active")}</label></div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      </div>
      <DialogFooter><Button type="button" size="sm" variant="outline" disabled={busy} onClick={onClose}>{t("inventoryOps.cancel")}</Button><Button type="submit" size="sm" disabled={busy || !values.code.trim() || !values.name.trim()}>{t("inventoryOps.saveSupplier")}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

function PriceListDialog({ open, supplier, canCreate, canEdit, onClose, onCloseAutoFocus }: { open: boolean; supplier: Supplier; canCreate: boolean; canEdit: boolean; onClose: () => void; onCloseAutoFocus: (event: Event) => void }) {
  const { t, translateError, language } = useTranslation();
  const { user } = useSession();
  const canSelectProduct = canCreate && Boolean(user?.permissions.includes("products.read"));
  const formId = useId();
  const lock = useRef(false);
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
    if (!(editing ? canEdit : canSelectProduct) || lock.current || !line.product_id || !line.cost.trim()) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await api.request(path + (editing ? "/" + editing.id : ""), { method: editing ? "PATCH" : "POST", body: JSON.stringify({ product_id: Number(line.product_id), supplier_sku: line.supplier_sku || null, cost: line.cost, active: line.active, ...(editing && { valid_from: editing.valid_from ?? null, valid_until: editing.valid_until ?? null }) }) });
      setLine(emptyPrice); setEditing(null); r.reload(); toast.success(t("inventoryOps.priceListSaved"));
    } catch (e) { setError(e instanceof Error ? translateError(e.message) : t("inventoryOps.priceListSaveFailed")); }
    finally { lock.current = false; setBusy(false); }
  };
  const showForm = editing ? canEdit : canSelectProduct;
  const cancelEdit = () => { setEditing(null); setLine(emptyPrice); setError(""); };
  return <Dialog open={open} onOpenChange={(next) => !next && !lock.current && onClose()}><DialogContent className="crm-procurement-dialog crm-procurement-dialog-wide" onCloseAutoFocus={onCloseAutoFocus}>
    <DialogHeader><DialogTitle>{t("inventoryOps.priceListFor", { supplier: supplier.name })}</DialogTitle><DialogDescription>{t("inventoryOps.priceListDescription")}</DialogDescription></DialogHeader>
    <div className="crm-procurement-dialog-body">
    {r.error && <p role="alert">{translateError(r.error)}</p>}
    {r.loading && <CrmLoading label={t("common.loading")} announcementOnly={!r.data?.data.length} />}<Table aria-busy={r.loading}><TableHeader><TableRow>{["product", "supplierSku", "netCost", "status"].map((key) => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}{canEdit && <TableHead>{t("common.actions")}</TableHead>}</TableRow></TableHeader>
      <TableBody>{r.loading && !r.data?.data.length && <CrmLoadingRows columns={canEdit ? 5 : 4} rows={6} />}{r.data?.data.map((item) => <TableRow key={item.id}><TableCell>{item.product?.name ?? item.product_id}<p>{item.product?.sku}</p></TableCell><TableCell>{item.supplier_sku || "-"}</TableCell><TableCell className="text-end">{money(item.cost_minor, item.price_decimals, language, item.currency)}</TableCell><TableCell>{t(item.active ? "inventoryOps.active" : "inventoryOps.inactive")}</TableCell>
        {canEdit && <TableCell><Button size="sm" variant="outline" onClick={() => { setError(""); setEditing(item); setLine({ product_id: String(item.product_id), supplier_sku: item.supplier_sku ?? "", cost: (item.cost_minor / 10 ** item.price_decimals).toFixed(item.price_decimals), active: item.active }); }}>{t("inventoryOps.edit")}</Button></TableCell>}
      </TableRow>)}</TableBody></Table>
    <div className="crm-supplier-pagination"><Button size="sm" variant="outline" disabled={r.loading || page === 1} onClick={() => setPage((p) => p - 1)}>{t("common.previous")}</Button><span>{r.data?.current_page ?? page} / {r.data?.last_page ?? 1}</span><Button size="sm" variant="outline" disabled={r.loading || page >= (r.data?.last_page ?? 1)} onClick={() => setPage((p) => p + 1)}>{t("common.next")}</Button></div>
    {showForm && <form id={formId} onSubmit={save} className="crm-procurement-panel">
      <h3>{t("inventoryOps.addOrUpdatePrice")}</h3>
      <fieldset disabled={busy} className="crm-procurement-fields">
      <div><Label htmlFor="supplier-price-product">{t("inventoryOps.product")}</Label>{editing ? <Input id="supplier-price-product" readOnly value={editing.product?.name ?? String(editing.product_id)} /> : <select id="supplier-price-product" value={line.product_id} onChange={(event) => setLine((current) => ({ ...current, product_id: event.target.value }))}><option value="">{t("inventoryOps.selectProduct")}</option>{products.data?.data.map((p) => <option value={p.id} key={p.id}>{p.name} / {p.sku}</option>)}</select>}</div>
      <Field label={t("inventoryOps.supplierSku")} value={line.supplier_sku} onChange={(supplier_sku) => setLine((current) => ({ ...current, supplier_sku }))} />
      <Field label={t("inventoryOps.netCost")} value={line.cost} onChange={(cost) => setLine((current) => ({ ...current, cost }))} />
      <div className="crm-procurement-checks"><label><input type="checkbox" checked={line.active} onChange={(event) => setLine((current) => ({ ...current, active: event.target.checked }))} />{t("inventoryOps.active")}</label></div>
    </fieldset>{products.error && !editing && <p role="alert">{translateError(products.error)}</p>}{error && <p role="alert">{error}</p>}
    </form>}
    </div>
    <DialogFooter>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onClose}>{t("common.close")}</Button>
      {supplier.kind === "supplier" && <Button asChild size="sm" variant="outline"><Link to={supplierCatalogueUrl(supplier.id)}>{t("catalogue.title")}</Link></Button>}
      {editing && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={cancelEdit}>{t("inventoryOps.cancel")}</Button>}
      {showForm && <Button type="submit" form={formId} size="sm" disabled={busy || !line.product_id || !line.cost.trim()}>{t("inventoryOps.addOrUpdatePrice")}</Button>}
    </DialogFooter>
  </DialogContent></Dialog>;
}
