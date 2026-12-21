import { useState } from "react";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import type { Product } from "../../../../contracts/commerce";
import { locationType, pageUrl, status, type Batch, type Location, type Transfer } from "./procurement-workbench-shared";
import { InventoryActions } from "./InventoryOperationsFrame";
import "./procurement-stock-operations.css";

const emptyLocation = { code: "", name: "", location_type: "warehouse", active: true, is_default: false };
const validQuantity = (n: number) => Number.isInteger(n) && n >= 1 && n <= 1000000;
type TransferAction = "dispatch" | "receive";

export default function StockOperations() {
  const { user } = useSession();
  const canWrite = user?.permissions.includes("stock.write") === true;
  const canReadProducts = user?.permissions.includes("products.read") === true;
  const { t, translateError, language } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [locationKind, setLocationKind] = useState("");
  const [batchLocation, setBatchLocation] = useState("");
  const [batchExpiry, setBatchExpiry] = useState("");
  const [batchPage, setBatchPage] = useState(1);
  const [transferStatus, setTransferStatus] = useState("");
  const [transferPage, setTransferPage] = useState(1);
  const locations = useApiResource<{ data: Location[] }>("/stock-locations");
  const batches = useApiResource<Page<Batch>>(pageUrl("/inventory/batches", {
    page: String(batchPage), ...(batchLocation ? { location_id: batchLocation } : {}),
    ...(batchExpiry ? { expiring_before: batchExpiry } : {}),
  }));
  const transfers = useApiResource<Page<Transfer>>(pageUrl("/stock-transfers", {
    page: String(transferPage), ...(transferStatus ? { status: transferStatus } : {}),
  }));
  const [newLocation, setNewLocation] = useState(emptyLocation);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [transferOpen, setTransferOpen] = useState(false);
  const [pending, setPending] = useState<{ transfer: Transfer; action: TransferAction } | null>(null);
  const [transitionBusy, setTransitionBusy] = useState(false);
  const [transitionError, setTransitionError] = useState("");
  const allLocations = locations.data?.data ?? [];
  const visibleLocations = allLocations.filter(location => !locationKind || location.location_type === locationKind);
  const reason = (error: unknown, fallback: string) => error instanceof Error ? translateError(error.message) : fallback;
  async function addLocation() {
    if (!canWrite || locationBusy || !newLocation.code.trim() || !newLocation.name.trim()) return;
    setLocationBusy(true);
    setLocationError("");
    try {
      await api.post("/stock-locations", { ...newLocation, code: newLocation.code.trim(), name: newLocation.name.trim() });
      setNewLocation(emptyLocation); locations.reload(); toast.success(t("inventoryOps.locationCreated"));
    } catch (error) { setLocationError(reason(error, t("inventoryOps.locationCreateFailed"))); }
    finally { setLocationBusy(false); }
  }
  async function transition() {
    if (!canWrite || !pending || transitionBusy) return;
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
    {query.loading && <p role="status">{t("common.loading")}</p>}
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
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>{t("inventoryOps.stockTransfers")}</CardTitle></CardHeader>
        <CardContent>
          <label>{t("inventoryOps.status")} <select value={transferStatus} onChange={e => {setTransferStatus(e.target.value); setTransferPage(1);}}><option value="">{tr("All statuses", "Tutti gli stati")}</option>{["draft","in_transit","received","cancelled"].map(s => <option value={s} key={s}>{status(t,s)}</option>)}</select></label>
          {feedback(transfers, !transfers.data?.data.length)}
          <Table><TableHeader><TableRow>{["transfer","fromLocation","toLocation","status"].map(key => <TableHead key={key}>{t("inventoryOps." + key)}</TableHead>)}{canWrite && <TableHead>{t("desktop.actions")}</TableHead>}</TableRow></TableHeader>
            <TableBody>{transfers.data?.data.map(transfer => {
              const action: TransferAction | null = transfer.status === "draft" ? "dispatch" : transfer.status === "in_transit" ? "receive" : null;
              return <TableRow key={transfer.id}><TableCell>{transfer.number}</TableCell><TableCell>{transfer.from_location.name}</TableCell><TableCell>{transfer.to_location.name}</TableCell><TableCell><Badge variant="secondary">{status(t,transfer.status)}</Badge></TableCell>
                {canWrite && <TableCell>{action ? <Button size="sm" onClick={() => {setTransitionError(""); setPending({transfer,action});}}>{t("inventoryOps." + action)}</Button> : "—"}</TableCell>}</TableRow>;
            })}</TableBody>
          </Table>
          {pages(transferPage, transfers.data?.last_page, setTransferPage, transfers.loading)}
        </CardContent>
      </Card>
    </div>
    {canWrite && <InventoryActions><div className="crm-stock-side">
      <Card><CardHeader><CardTitle>{t("desktop.actions")}</CardTitle></CardHeader><CardContent>
        {canReadProducts ? <Button onClick={() => setTransferOpen(true)}>{t("inventoryOps.newTransfer")}</Button> : <p>{tr("Product access is required to select transfer items.", "Per selezionare gli articoli serve il permesso di lettura prodotti.")}</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{tr("New location","Nuova sede")}</CardTitle></CardHeader><CardContent>
        <label>{t("inventoryOps.code")}<Input maxLength={40} value={newLocation.code} onChange={e => setNewLocation(prev => ({...prev,code:e.target.value}))} /></label>
        <label>{t("inventoryOps.locationName")}<Input maxLength={100} value={newLocation.name} onChange={e => setNewLocation(prev => ({...prev,name:e.target.value}))} /></label>
        <label>{t("inventoryOps.locationType")} <select value={newLocation.location_type} onChange={e => setNewLocation(prev => ({...prev,location_type:e.target.value}))}>{typeOptions()}</select></label>
        <label className="crm-stock-check"><input type="checkbox" checked={newLocation.active} onChange={e => setNewLocation(prev => ({...prev,active:e.target.checked}))} />{t("status.active")}</label>
        <label className="crm-stock-check"><input type="checkbox" checked={newLocation.is_default} onChange={e => setNewLocation(prev => ({...prev,is_default:e.target.checked}))} />{t("inventoryOps.default")}</label>
        {newLocation.is_default && <p>{tr("This will replace the current default location.", "Questa sede sostituirà quella predefinita.")}</p>}
        {locationError && <p role="alert">{locationError}</p>}
        <div className="crm-stock-buttons"><Button disabled={locationBusy || !newLocation.code.trim() || !newLocation.name.trim()} onClick={() => void addLocation()}>{t("inventoryOps.add")}</Button><Button variant="outline" disabled={locationBusy} onClick={() => {setNewLocation(emptyLocation);setLocationError("");}}>{t("inventoryOps.cancel")}</Button></div>
      </CardContent></Card>
    </div></InventoryActions>}
    {canWrite && transferOpen && <TransferDialog locations={allLocations} onClose={() => setTransferOpen(false)} onSaved={() => {setTransferOpen(false);setTransferStatus("");setTransferPage(1);transfers.reload();}} />}
    {canWrite && pending && <Dialog open onOpenChange={open => {if (!open && !transitionBusy) setPending(null);}}><DialogContent className="crm-stock-dialog"><DialogHeader>
      <DialogTitle>{t("inventoryOps." + pending.action)}</DialogTitle><DialogDescription>{pending.transfer.number} · {pending.transfer.from_location.name} → {pending.transfer.to_location.name}</DialogDescription>
      </DialogHeader>{transitionError && <p role="alert">{transitionError}</p>}
      <div className="crm-stock-buttons"><Button variant="outline" disabled={transitionBusy} onClick={() => setPending(null)}>{t("inventoryOps.cancel")}</Button><Button disabled={transitionBusy || !!transitionError} onClick={() => void transition()}>{t("inventoryOps." + pending.action)}</Button></div>
    </DialogContent></Dialog>}
  </div>;
}

function TransferDialog({ locations, onClose, onSaved }: { locations: Location[]; onClose: () => void; onSaved: () => void }) {
  const { t, translateError, language } = useTranslation();
  const tr = (en: string, it: string) => language === "it" ? it : en;
  const [search, setSearch] = useState("");
  const products = useApiResource<Page<Product>>(pageUrl("/products", { status: "active", per_page: "100", search }));
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [lines, setLines] = useState<{ product_id: number; quantity: number; name: string }[]>([]);
  const [draft, setDraft] = useState({ product_id: 0, quantity: 1 });
  const [key] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const canSave = !!from && !!to && from !== to && lines.length > 0;
  const candidate = products.data?.data.find(p => p.id === draft.product_id);
  async function save() {
    if (busy || !canSave) return;
    setBusy(true); setError("");
    try {
      await api.post("/stock-transfers", { from_location_id: Number(from), to_location_id: Number(to), creation_key: key, items: lines.map(({product_id,quantity}) => ({product_id,quantity})) });
      toast.success(t("inventoryOps.transferCreated")); onSaved();
    } catch (error) { setError(error instanceof Error ? translateError(error.message) : t("inventoryOps.transferCreateFailed")); }
    finally { setBusy(false); }
  }
  const options = (exclude: string) => locations.filter(l => l.active && String(l.id) !== exclude).map(l => <option key={l.id} value={l.id}>{l.name}</option>);
  return <Dialog open onOpenChange={open => {if (!open && !busy) onClose();}}>
    <DialogContent className="crm-stock-dialog max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader><DialogTitle>{t("inventoryOps.newTransfer")}</DialogTitle><DialogDescription>{t("inventoryOps.transferDescription")}</DialogDescription></DialogHeader>
      <div className="crm-stock-filters">
        <label>{t("inventoryOps.fromLocation")}<select aria-label={t("inventoryOps.fromLocation")} value={from} disabled={busy} onChange={e => setFrom(e.target.value)}><option value="">—</option>{options(to)}</select></label>
        <label>{t("inventoryOps.toLocation")}<select aria-label={t("inventoryOps.toLocation")} value={to} disabled={busy} onChange={e => setTo(e.target.value)}><option value="">—</option>{options(from)}</select></label>
      </div>
      <label>{tr("Search active products","Cerca prodotti attivi")}<Input value={search} onChange={e => {setSearch(e.target.value);setDraft(prev => ({...prev,product_id:0}));}} /></label>
      {products.loading && <p role="status">{t("common.loading")}</p>}
      {products.error && <p role="alert">{translateError(products.error)}</p>}
      <div className="crm-stock-filters">
        <label>{t("inventoryOps.product")}<select aria-label={t("inventoryOps.product")} value={draft.product_id || ""} disabled={busy} onChange={e => setDraft(prev => ({...prev,product_id:Number(e.target.value)}))}><option value="">—</option>{products.data?.data.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
        <label>{t("inventoryOps.quantity")}<Input type="number" min={1} max={1000000} step={1} value={Number.isFinite(draft.quantity) ? draft.quantity : ""} disabled={busy} onChange={e => setDraft(prev => ({...prev,quantity:e.target.valueAsNumber}))} /></label>
        <Button variant="outline" disabled={busy || !candidate || !validQuantity(draft.quantity) || lines.length >= 100 || lines.some(line => line.product_id === draft.product_id)} onClick={() => {if (candidate) {setLines(prev => [...prev,{...draft,name:candidate.name}]);setDraft({product_id:0,quantity:1});}}}>{t("inventoryOps.addLine")}</Button>
      </div>
      <Table><TableHeader><TableRow><TableHead>{t("inventoryOps.product")}</TableHead><TableHead>{t("inventoryOps.quantity")}</TableHead><TableHead>{t("desktop.actions")}</TableHead></TableRow></TableHeader>
        <TableBody>{lines.map(line => <TableRow key={line.product_id}><TableCell>{line.name}</TableCell><TableCell>{line.quantity}</TableCell><TableCell><Button size="sm" variant="outline" disabled={busy} onClick={() => setLines(prev => prev.filter(item => item.product_id !== line.product_id))}>{t("inventoryOps.remove")}</Button></TableCell></TableRow>)}</TableBody>
      </Table>
      {error && <p role="alert">{error}</p>}
      <div className="crm-stock-buttons"><Button variant="outline" disabled={busy} onClick={onClose}>{t("inventoryOps.cancel")}</Button><Button disabled={busy || !canSave} onClick={() => void save()}>{t("inventoryOps.createTransfer")}</Button></div>
    </DialogContent>
  </Dialog>;
}
