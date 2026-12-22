import { CrmLoading } from "@/components/ui/crm-loading";
import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRightLeft, Boxes, MapPin } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { Product } from "../../../../contracts/commerce";
import { locationType, pageUrl, status, type Batch, type Location, type PurchaseOrder, type Transfer } from "./procurement-workbench-shared";
import { InventoryActions } from "./InventoryOperationsFrame";
import "./procurement-stock-operations.css";
import "./procurement-dialog.css";

const emptyLocation = { code: "", name: "", location_type: "warehouse", active: true, is_default: false };
const validQuantity = (n: number) => Number.isInteger(n) && n >= 1 && n <= 1000000;
type TransferAction = "dispatch" | "receive";

export default function StockOperations() {
  const { user } = useSession();
  const canWrite = user?.permissions.includes("stock.write") === true;
  const hasAction = (action: string) => !user?.role?.startsWith("operator_") || user.permissions.includes(action);
  const canPostTransfer = canWrite && hasAction("stock.transfer_post");
  const canCreateTransfer = canWrite && hasAction("stock.transfer_create");
  const canCreateLocation = canWrite && hasAction("stock.location_create");
  const canReadProducts = user?.permissions.includes("products.read") === true;
  const canReceive = canWrite && hasAction("procurement.receive") && user?.permissions.includes("procurement.read") === true && user.permissions.includes("procurement.write");
  const { t, translateError, language } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [locationKind, setLocationKind] = useState("");
  const [batchLocation, setBatchLocation] = useState("");
  const [batchExpiry, setBatchExpiry] = useState("");
  const [batchPage, setBatchPage] = useState(1);
  const [params,setParams]=useSearchParams();
  const linkedTransfer=params.get("transfer");
  const transferId=linkedTransfer && /^\d+$/.test(linkedTransfer) && Number(linkedTransfer)>0 ? linkedTransfer : undefined;
  const [transferStatus, setTransferStatus] = useState("");
  const [transferPage, setTransferPage] = useState(1);
  const locations = useApiResource<{ data: Location[] }>("/stock-locations");
  const batches = useApiResource<Page<Batch>>(pageUrl("/inventory/batches", {
    page: String(batchPage), ...(batchLocation ? { location_id: batchLocation } : {}),
    ...(batchExpiry ? { expiring_before: batchExpiry } : {}),
  }));
  const transfers = useApiResource<Page<Transfer>>(pageUrl("/stock-transfers", {
    page: String(transferPage), ...(transferId ? {id:transferId} : {}), ...(transferStatus ? { status: transferStatus } : {}),
  }));
  const [pending, setPending] = useState<{ transfer: Transfer; action: TransferAction } | null>(null);
  const [transitionBusy, setTransitionBusy] = useState(false);
  const [transitionError, setTransitionError] = useState("");
  const allLocations = locations.data?.data ?? [];
  const visibleLocations = allLocations.filter(location => !locationKind || location.location_type === locationKind);
  const reason = (error: unknown, fallback: string) => error instanceof Error ? translateError(error.message) : fallback;
  async function transition() {
    if (!canPostTransfer || !pending || transitionBusy) return;
    const { transfer, action } = pending;
    setTransitionBusy(true);
    setTransitionError("");
    try {
      await api.post("/stock-transfers/" + transfer.id + "/transition", { action, version: transfer.version });
      toast.success(t(action === "dispatch" ? "inventoryOps.transferDispatched" : "inventoryOps.transferReceived"));
      setPending(null); transfers.reload(); batches.reload();
    } catch (error) { setTransitionError(reason(error, t("inventoryOps.transferActionFailed"))); transfers.reload(); }
    finally { setTransitionBusy(false); }
  }
  const feedback = (query: { loading: boolean; error: string; reload: () => void }, empty: boolean) => <>
    {query.loading && <CrmLoading label={t("common.loading")} />}
    {query.error && <div><p role="alert">{translateError(query.error)}</p><Button variant="outline" onClick={query.reload}>{t("common.retry")}</Button></div>}
    {!query.loading && !query.error && empty && <p>{tr("No records match.", "Nessun risultato.")}</p>}
  </>;
  const pages = (page: number, last: number | undefined, change: (n: number) => void, loading: boolean) => <div className="crm-stock-pages">
    <Button variant="outline" size="sm" disabled={loading || page <= 1} onClick={() => change(page - 1)}>{tr("Previous", "Precedente")}</Button>
    <span>{page} / {last ?? 1}</span>
    <Button variant="outline" size="sm" disabled={loading || page >= (last ?? 1)} onClick={() => change(page + 1)}>{tr("Next", "Successiva")}</Button>
  </div>;
  const typeOptions = () => ["warehouse", "store", "lab"].map(kind => <option key={kind} value={kind}>{locationType(t, kind)}</option>);
  const yes = tr("Yes", "Sì"), no = tr("No", "No");
  return <div className="crm-stock-operations">
    <div className="crm-stock-main">
      <Card><CardHeader><CardTitle>{t("inventoryOps.locationsWarehouses")}</CardTitle></CardHeader>
        <CardContent>
          <label>{t("inventoryOps.locationType")} <select value={locationKind} onChange={e => setLocationKind(e.target.value)}><option value="">{tr("All types", "Tutti i tipi")}</option>{typeOptions()}</select></label>
          {feedback(locations, !visibleLocations.length)}
          <Table><TableHeader><TableRow>{["code", "location", "type", "default", "status"].map(key => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{visibleLocations.map(location => <TableRow key={location.id}><TableCell>{location.code}</TableCell><TableCell>{location.name}</TableCell><TableCell>{locationType(t, location.location_type)}</TableCell><TableCell>{location.is_default ? yes : no}</TableCell><TableCell><Badge variant="outline">{location.active ? t("status.active") : tr("Inactive", "Inattivo")}</Badge></TableCell></TableRow>)}</TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>{t("inventoryOps.batchTraceability")}</CardTitle></CardHeader>
        <CardContent>
          <div className="crm-stock-filters">
            <label>{t("inventoryOps.location")} <select value={batchLocation} onChange={e => { setBatchLocation(e.target.value); setBatchPage(1); }}><option value="">{tr("All locations", "Tutte le sedi")}</option>{allLocations.map(l => <option value={l.id} key={l.id}>{l.name}</option>)}</select></label>
            <label>{tr("Expires on or before", "Scadenza entro il")} <Input type="date" value={batchExpiry} onChange={e => {setBatchExpiry(e.target.value); setBatchPage(1);}} /></label>
          </div>
          {feedback(batches, !batches.data?.data.length)}
          <Table><TableHeader><TableRow>{["product","lot","location","onHand","expiry"].map(key => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{batches.data?.data.map(batch => <TableRow key={batch.id}><TableCell>{batch.product?.name}<p className="text-xs text-muted-foreground">{batch.product?.sku}</p></TableCell><TableCell>{batch.lot_number}</TableCell><TableCell>{batch.location?.name}</TableCell><TableCell>{batch.quantity_on_hand}</TableCell><TableCell>{batch.expires_on || "—"}</TableCell></TableRow>)}</TableBody>
          </Table>
          {pages(batchPage, batches.data?.last_page, setBatchPage, batches.loading)}
          <div className="crm-stock-receiving">
            <p>{tr("Batch quantities and expiry dates are recorded when stock is received against a purchase order.", "Quantità e scadenza dei lotti si registrano quando si riceve la merce da un ordine di acquisto.")}</p>
            {canReceive && <BatchReceivingDialog />}
          </div>
        </CardContent>
      </Card>
      <Card id="warehouse-transfers"><CardHeader><CardTitle>{t("inventoryOps.stockTransfers")}</CardTitle></CardHeader>
        <CardContent>
          <label>{t("inventoryOps.status")} <select value={transferStatus} onChange={e => {setTransferStatus(e.target.value); setTransferPage(1);}}><option value="">{tr("All statuses", "Tutti gli stati")}</option>{["draft","in_transit","received","cancelled"].map(s => <option value={s} key={s}>{status(t,s)}</option>)}</select></label>
          {transferId && <Button size="sm" variant="outline" onClick={()=>{setTransferPage(1);setParams(p=>{const next=new URLSearchParams(p);next.delete("transfer");return next;});}}>{tr("Show all transfers","Mostra tutti i trasferimenti")}</Button>}
          {feedback(transfers, !transfers.data?.data.length)}
          <Table><TableHeader><TableRow>{["transfer","fromLocation","toLocation","status"].map(key => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}{canPostTransfer && <TableHead>{t("desktop.actions")}</TableHead>}</TableRow></TableHeader>
            <TableBody>{transfers.data?.data.map(transfer => {
              const action: TransferAction | null = transfer.status === "draft" ? "dispatch" : transfer.status === "in_transit" ? "receive" : null;
              return <TableRow key={transfer.id}><TableCell>{transfer.number}</TableCell><TableCell>{transfer.from_location.name}</TableCell><TableCell>{transfer.to_location.name}</TableCell><TableCell><Badge variant="secondary">{status(t,transfer.status)}</Badge></TableCell>
                {canPostTransfer && <TableCell>{action ? <Button size="sm" onClick={() => {setTransitionError(""); setPending({transfer,action});}}>{t("inventoryOps." + action)}</Button> : "—"}</TableCell>}</TableRow>;
            })}</TableBody>
          </Table>
          {pages(transferPage, transfers.data?.last_page, setTransferPage, transfers.loading)}
        </CardContent>
      </Card>
    </div>
    {(canCreateLocation || canCreateTransfer) && <InventoryActions><div className="crm-stock-side">
      <Card><CardHeader><CardTitle>{t("desktop.actions")}</CardTitle></CardHeader><CardContent>
        {canCreateLocation && <LocationDialog onSaved={locations.reload} />}
        {canCreateTransfer && (canReadProducts ? <TransferDialog locations={allLocations} onSaved={() => {setTransferStatus("");setTransferPage(1);transfers.reload();}} /> : <p>{tr("Product access is required to select transfer items.", "Per selezionare gli articoli serve il permesso di lettura prodotti.")}</p>)}
      </CardContent></Card>
    </div></InventoryActions>}
    {canPostTransfer && pending && <Dialog open onOpenChange={open => {if (!open && !transitionBusy) setPending(null);}}><DialogContent className="crm-procurement-dialog"><DialogHeader>
      <DialogTitle>{t("inventoryOps." + pending.action)}</DialogTitle><DialogDescription>{pending.transfer.number} · {pending.transfer.from_location.name} → {pending.transfer.to_location.name}</DialogDescription>
      </DialogHeader>{transitionError && <p className="crm-procurement-dialog-body" role="alert">{transitionError}</p>}
      <DialogFooter><Button variant="outline" size="sm" disabled={transitionBusy} onClick={() => setPending(null)}>{t("inventoryOps.cancel")}</Button><Button size="sm" disabled={transitionBusy || !!transitionError} onClick={() => void transition()}>{t("inventoryOps." + pending.action)}</Button></DialogFooter>
    </DialogContent></Dialog>}
  </div>;
}

function LocationDialog({ onSaved }: { onSaved: () => void }) {
  const { language, t, translateError } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [draft, setDraft] = useState(emptyLocation);
  const [error, setError] = useState("");
  const change = (key: keyof typeof emptyLocation, value: string | boolean) => setDraft(current => ({ ...current, [key]: value }));
  const valid = !!draft.code.trim() && !!draft.name.trim();
  function changeOpen(next: boolean) {
    if (!next && lock.current) return;
    if (next) { setDraft(emptyLocation); setError(""); }
    setOpen(next);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await api.post("/stock-locations", { ...draft, code: draft.code.trim(), name: draft.name.trim() });
      setOpen(false); onSaved(); toast.success(t("inventoryOps.locationCreated"));
    } catch (error) { setError(error instanceof Error ? translateError(error.message) : t("inventoryOps.locationCreateFailed")); }
    finally { lock.current = false; setBusy(false); }
  }
  const title = tr("New location", "Nuova sede");
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button className="crm-inventory-command" size="sm"><MapPin aria-hidden="true" />{title}</Button></DialogTrigger>
    <DialogContent className="crm-procurement-dialog">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{tr("Create a stock location for this shop.", "Crea una sede di magazzino per questo negozio.")}</DialogDescription></DialogHeader>
      <form onSubmit={submit}>
        <div className="crm-procurement-dialog-body">
          <fieldset disabled={busy} className="crm-procurement-fields">
            <label><span>{t("inventoryOps.code")}</span><Input maxLength={40} value={draft.code} onChange={e => change("code", e.target.value)} /></label>
            <label><span>{t("inventoryOps.locationName")}</span><Input maxLength={100} value={draft.name} onChange={e => change("name", e.target.value)} /></label>
            <label><span>{t("inventoryOps.locationType")}</span><select aria-label={t("inventoryOps.locationType")} value={draft.location_type} onChange={e => change("location_type", e.target.value)}>{["warehouse", "store", "lab"].map(kind => <option key={kind} value={kind}>{locationType(t, kind)}</option>)}</select></label>
            <div className="crm-procurement-checks">
              <label><input type="checkbox" checked={draft.active} onChange={e => change("active", e.target.checked)} />{t("status.active")}</label>
              <label><input type="checkbox" checked={draft.is_default} onChange={e => change("is_default", e.target.checked)} />{t("inventoryOps.default")}</label>
            </div>
          </fieldset>
          {draft.is_default && <p role="status">{tr("This will replace the current default location.", "Questa sede sostituirà quella predefinita.")}</p>}
          {error && <p role="alert">{error}</p>}
        </div>
        <DialogFooter><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => changeOpen(false)}>{t("inventoryOps.cancel")}</Button><Button type="submit" size="sm" disabled={busy || !valid}>{t("inventoryOps.add")}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function BatchReceivingDialog() {
  const { language, t, translateError } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState("ordered");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState("");
  const orders = useApiResource<Page<PurchaseOrder>>(open ? pageUrl("/purchase-orders", { status: state, page: String(page) }) : null);
  const selected = orders.data?.data.find(order => String(order.id) === selection);
  function changeOpen(next: boolean) {
    if (next) { setState("ordered"); setPage(1); setSelection(""); }
    setOpen(next);
  }
  function continueToReceipt() {
    if (!selected || orders.loading || orders.error) return;
    setOpen(false);
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set("section", "orders"); next.set("receiptOrder", String(selected.id));
      return next;
    });
  }
  const title = tr("Receive a batch", "Ricevi un lotto");
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button className="crm-inventory-command" variant="outline" size="sm"><Boxes aria-hidden="true" />{title}</Button></DialogTrigger>
    <DialogContent className="crm-procurement-dialog">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{tr("Choose an open purchase order. Its receiving screen records the product, quantity, lot and expiry together.", "Scegli un ordine di acquisto aperto. La ricezione registra insieme prodotto, quantità, lotto e scadenza.")}</DialogDescription></DialogHeader>
      <div className="crm-procurement-dialog-body">
        <div className="crm-procurement-fields">
          <label><span>{t("inventoryOps.status")}</span><select aria-label={t("inventoryOps.status")} value={state} onChange={e => {setState(e.target.value);setPage(1);setSelection("");}}>{["ordered", "partially_received"].map(value => <option key={value} value={value}>{status(t, value)}</option>)}</select></label>
          <label><span>{t("inventoryOps.order")}</span><select aria-label={t("inventoryOps.order")} value={selection} disabled={orders.loading || !!orders.error} onChange={e => setSelection(e.target.value)}><option value="">{t("common.dash")}</option>{orders.data?.data.map(order => <option key={order.id} value={order.id}>{order.number} · {order.supplier.name} · {order.location.name}</option>)}</select></label>
        </div>
        {orders.loading && <CrmLoading label={t("common.loading")} />}
        {orders.error && <div role="alert">{translateError(orders.error)} <Button type="button" size="sm" variant="outline" onClick={orders.reload}>{t("common.retry")}</Button></div>}
        {!orders.loading && !orders.error && !orders.data?.data.length && <p role="status">{tr("No purchase orders are awaiting receipt in this status.", "Nessun ordine con questo stato è in attesa di ricezione.")}</p>}
        {(orders.data?.last_page ?? 1) > 1 && <div className="crm-stock-pages">
          <Button size="sm" variant="outline" disabled={orders.loading || page <= 1} onClick={() => {setPage(page - 1);setSelection("");}}>{t("common.previous")}</Button>
          <span>{page} / {orders.data?.last_page}</span>
          <Button size="sm" variant="outline" disabled={orders.loading || page >= (orders.data?.last_page ?? 1)} onClick={() => {setPage(page + 1);setSelection("");}}>{t("common.next")}</Button>
        </div>}
      </div>
      <DialogFooter><Button size="sm" variant="outline" onClick={() => changeOpen(false)}>{t("inventoryOps.cancel")}</Button><Button size="sm" disabled={!selected || orders.loading || !!orders.error} onClick={continueToReceipt}>{tr("Open purchase order", "Apri ordine di acquisto")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function TransferDialog({ locations, onSaved }: { locations: Location[]; onSaved: () => void }) {
  const { t, translateError, language } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const products = useApiResource<Page<Product>>(open ? pageUrl("/products", { status: "active", per_page: "100", search }) : null);
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [lines, setLines] = useState<{ product_id: number; quantity: number; name: string }[]>([]);
  const [draft, setDraft] = useState({ product_id: 0, quantity: 1 });
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const canSave = !!from && !!to && from !== to && lines.length > 0;
  const candidate = products.data?.data.find(p => p.id === draft.product_id);
  function changeOpen(next: boolean) {
    if (!next && lock.current) return;
    if (next) {
      setFrom(""); setTo(""); setSearch(""); setLines([]); setDraft({product_id:0,quantity:1}); setError("");
      request.current = null;
    }
    setOpen(next);
  }
  async function save() {
    if (lock.current || !canSave) return;
    const body = { from_location_id: Number(from), to_location_id: Number(to), items: lines.map(({product_id,quantity}) => ({product_id,quantity})) };
    const fingerprint = JSON.stringify(body);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    lock.current = true; setBusy(true); setError("");
    try {
      await api.post("/stock-transfers", { ...body, creation_key: request.current.key });
      toast.success(t("inventoryOps.transferCreated")); setOpen(false); onSaved();
    } catch (error) { setError(error instanceof Error ? translateError(error.message) : t("inventoryOps.transferCreateFailed")); }
    finally { lock.current = false; setBusy(false); }
  }
  const options = (exclude: string) => locations.filter(l => l.active && String(l.id) !== exclude).map(l => <option key={l.id} value={l.id}>{l.name}</option>);
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button className="crm-inventory-command" size="sm"><ArrowRightLeft aria-hidden="true" />{t("inventoryOps.newTransfer")}</Button></DialogTrigger>
    <DialogContent className="crm-procurement-dialog crm-procurement-dialog-wide">
      <DialogHeader><DialogTitle>{t("inventoryOps.newTransfer")}</DialogTitle><DialogDescription>{t("inventoryOps.transferDescription")}</DialogDescription></DialogHeader>
      <div className="crm-procurement-dialog-body">
      <div className="crm-procurement-fields">
        <label><span>{t("inventoryOps.fromLocation")}</span><select aria-label={t("inventoryOps.fromLocation")} value={from} disabled={busy} onChange={e => setFrom(e.target.value)}><option value="">—</option>{options(to)}</select></label>
        <label><span>{t("inventoryOps.toLocation")}</span><select aria-label={t("inventoryOps.toLocation")} value={to} disabled={busy} onChange={e => setTo(e.target.value)}><option value="">—</option>{options(from)}</select></label>
      </div>
      <label className="crm-procurement-search"><span>{tr("Search active products","Cerca prodotti attivi")}</span><Input value={search} onChange={e => {setSearch(e.target.value);setDraft(prev => ({...prev,product_id:0}));}} /></label>
      {products.loading && <CrmLoading label={t("common.loading")} />}
      {products.error && <p role="alert">{translateError(products.error)}</p>}
      <div className="crm-procurement-fields crm-procurement-transfer-line">
        <label><span>{t("inventoryOps.product")}</span><select aria-label={t("inventoryOps.product")} value={draft.product_id || ""} disabled={busy} onChange={e => setDraft(prev => ({...prev,product_id:Number(e.target.value)}))}><option value="">—</option>{products.data?.data.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
        <label><span>{t("inventoryOps.quantity")}</span><Input type="number" min={1} max={1000000} step={1} value={Number.isFinite(draft.quantity) ? draft.quantity : ""} disabled={busy} onChange={e => setDraft(prev => ({...prev,quantity:e.target.valueAsNumber}))} /></label>
        <Button variant="outline" disabled={busy || !candidate || !validQuantity(draft.quantity) || lines.length >= 100 || lines.some(line => line.product_id === draft.product_id)} onClick={() => {if (candidate) {setLines(prev => [...prev,{...draft,name:candidate.name}]);setDraft({product_id:0,quantity:1});}}}>{t("inventoryOps.addLine")}</Button>
      </div>
      <Table><TableHeader><TableRow><TableHead>{t("inventoryOps.product")}</TableHead><TableHead>{t("inventoryOps.quantity")}</TableHead><TableHead>{t("desktop.actions")}</TableHead></TableRow></TableHeader>
        <TableBody>{lines.map(line => <TableRow key={line.product_id}><TableCell>{line.name}</TableCell><TableCell>{line.quantity}</TableCell><TableCell><Button size="sm" variant="outline" disabled={busy} onClick={() => setLines(prev => prev.filter(item => item.product_id !== line.product_id))}>{t("inventoryOps.remove")}</Button></TableCell></TableRow>)}</TableBody>
      </Table>
      {error && <p role="alert">{error}</p>}
      </div>
      <DialogFooter><Button size="sm" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>{t("inventoryOps.cancel")}</Button><Button size="sm" disabled={busy || !canSave} onClick={() => void save()}>{t("inventoryOps.createTransfer")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
