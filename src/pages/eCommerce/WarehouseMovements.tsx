import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Paging } from "./catalog-shared";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import { useWarehouseStockLabels, warehouseDate, type StockFilters, type WarehouseBalance } from "./Inventory";
import type { StockMovement } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import { ApiError } from "../../../../contracts/session";
import "./warehouse-stock.css";

type WarehouseMovement = StockMovement & {
  product_id: number;
  location_id: number;
  location: { id: number; name: string; active: boolean } | null;
  product: { id: number; sku: string; name: string } | null;
  actor_name: string | null;
  balance_version: number | null;
};
type Confirmed = { path: string; key: string; label: string; body: { version: number; reason: string; kind?: "adjustment"; quantity?: number; location_id?: number } };
const KINDS = ["receipt", "adjustment", "adjustment_reversal", "reservation", "release", "fulfilment", "sale_reversal", "purchase_receipt", "purchase_return", "transfer_out", "transfer_in", "vista_allocation", "vista_reservation", "vista_release"];
const unsignedId = (val: string | null) => val && /^[1-9]\d{0,14}$/.test(val) ? val : "";
const delta = (n: number) => n > 0 ? "+" + n : String(n);

export default function WarehouseMovements({ outgoing = false }: { outgoing?: boolean }) {
  const { user } = useSession();
  const { t, local, language, translateError } = useWarehouseStockLabels();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [operator, setOperator] = useState("");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selection, select] = useState<number | null>(null);
  const [dialog, showDialog] = useState<"outgoing" | WarehouseMovement | null>(null);
  const readable = !!user?.permissions.includes("stock.read");
  const writable = !!user?.permissions.includes("stock.write");
  const productId = unsignedId(params.get("product_id"));
  const location = unsignedId(params.get("location_id"));
  const validDates = !!(from && to && from <= to);
  const q = new URLSearchParams({ page: String(page), outgoing: outgoing ? "1" : "0" });
  for (const [key, value] of Object.entries({ search, operator, kind, location_id: location, product_id: productId, from: validDates ? from : "", to: validDates ? to : "" })) if (value) q.set(key, value);
  const r = useApiResource<Page<WarehouseMovement>>(readable ? "/warehouse/movements?" + q : null);
  const filters = useApiResource<StockFilters>(readable ? "/warehouse/stock-filters" : null);
  const rows = r.error ? [] : r.data?.data ?? [];
  const selected = rows.find(row => row.id === selection) ?? rows[0];
  const canReverse = writable && !!user?.permissions.includes("stock.edit") && !!selected && !!selected.location?.active && !!selected.balance_version && !selected.reversal && selected.subject_type !== "stock_entry" && ["adjustment", "receipt"].includes(selected.kind);
  const canOutgoing = writable && !!user?.permissions.includes("stock.create");
  const title = outgoing ? local("Stock outgoing", "Scarico merce") : local("Stock movement history", "Storico movimenti di magazzino");
  const reset = (next = 1) => { setPage(next); select(null); };
  const setQueryParam = (key: string, value: string) => {
    reset();
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });
  };
  const refer = (row: WarehouseMovement) => {
    if (!row.subject_type || !row.subject_id) return t("common.dash");
    const name = { order: local("Order", "Ordine"), purchase_order: local("Purchase order", "Ordine di acquisto"), stock_transfer: local("Transfer", "Trasferimento"), stock_movement: local("Movement", "Movimento"), stock_entry: local("Stock entry", "Carico magazzino"), vista_outbox: "Vista Express" }[row.subject_type] ?? row.subject_type;
    const label = name + " #" + row.subject_id;
    if (row.subject_type === "order" && user?.permissions.includes("orders.read")) return <Link to={"/orders/" + row.subject_id}>{label}</Link>;
    if (row.subject_type === "purchase_order" && user?.permissions.includes("procurement.read")) return <Link to={"/inventory/operations?section=orders&receiptOrder=" + row.subject_id}>{label}</Link>;
    if (row.subject_type === "stock_entry") return <Link to={"/warehouse/entries?entry=" + row.subject_id}>{label}</Link>;
    if (row.subject_type === "stock_transfer") return <Link to="/inventory/operations?section=stock">{label}</Link>;
    return label;
  };
  if (!readable) return <p role="alert">{t("inventoryOps.noAccess")}</p>;
  return <InventoryOperationsFrame current="balances" title={title}
    subtitle={outgoing ? local("Completed sales and dispatches appear automatically. Record manual outgoings only for stock leaving outside those workflows.", "Vendite concluse e spedizioni compaiono automaticamente. Registra uno scarico manuale solo per uscite estranee a tali flussi.") : undefined}
    actions={<>
      {canOutgoing && <button type="button" onClick={() => showDialog("outgoing")}>{local("Record outgoing", "Registra scarico")}</button>}
      {canReverse && <button type="button" onClick={() => showDialog(selected)}>{local("Reverse selected movement", "Storna movimento selezionato")}</button>}
      <Link to="/inventory">{t("products.stockBalances")}</Link>
      <Link to={outgoing ? "/warehouse/movements" : "/warehouse/outgoing"}>{outgoing ? local("All movements", "Tutti i movimenti") : local("Stock outgoing", "Scarico merce")}</Link>
      <button type="button" onClick={r.reload} disabled={r.loading}>{t("common.refresh")}</button>
    </>}>
    <div className="crm-stock-balances">
      <div className="crm-stock-balance-filters" role="group" aria-label={local("Movement filters", "Filtri movimenti")}>
        <label>{local("Product, SKU or barcode", "Prodotto, SKU o codice a barre")}<input value={search} maxLength={150} onChange={e => { setSearch(e.target.value); reset(); }}/></label>
        <label>{t("inventoryOps.location")}<select value={location} onChange={e => setQueryParam("location_id", e.target.value)}>
          <option value="">{local("All locations", "Tutte le sedi")}</option>
          {filters.data?.data.locations.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <label>{t("products.movementType")}<select value={kind} onChange={e => { setKind(e.target.value); reset(); }}>
          <option value="">{t("products.allMovements")}</option>
          {KINDS.map(value => <option key={value} value={value}>{movementLabel(value, t, local)}</option>)}
        </select></label>
        <label>{t("common.actor")}<input value={operator} maxLength={150} onChange={e => { setOperator(e.target.value); reset(); }}/></label>
        <label>{local("From", "Da")}<input type="date" max={to || undefined} value={from} onChange={e => { setFrom(e.target.value); reset(); }}/></label>
        <label>{local("Through", "A")}<input type="date" min={from || undefined} value={to} onChange={e => { setTo(e.target.value); reset(); }}/></label>
        {productId && <button type="button" onClick={() => setQueryParam("product_id", "")}>{local("Clear product filter", "Rimuovi filtro prodotto")} #{productId}</button>}
      </div>
      {(from || to) && !validDates && <p role="status">{local("Enter a valid pair of dates. Showing all dates in the meantime.", "Inserire un intervallo valido. Nel frattempo sono mostrate tutte le date.")}</p>}
      {filters.error && <p role="alert">{translateError(filters.error)}</p>}
      {r.error && <p role="alert">{translateError(r.error)}</p>}
      <div className="crm-loading-slot">{r.loading && <CrmLoading label={t("products.loadingStockHistory")} />}</div>
      <div className="crm-stock-balance-table crm-warehouse-wide-table" role="region" tabIndex={0} aria-label={title}>
        <table aria-label={title} aria-busy={r.loading}>
          <thead><tr>{[local("Date / time", "Data / ora"), t("products.colSku"), t("inventoryOps.location"), t("products.colMovement"), t("products.colQuantityChange"),
            t("products.colReservedChange"), t("common.actor"), t("common.reason"), local("Source", "Origine")].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>
                {r.loading && !(rows.length) && <CrmLoadingRows columns={9} rows={8} />}{rows.map(row => <tr key={row.id} className={selected?.id === row.id ? "is-selected" : undefined}>
            <td><button type="button" aria-pressed={selected?.id === row.id} onClick={() => select(row.id)}>
              {warehouseDate(row.created_at, language, user?.shop?.timezone, true)} · #{row.id}
            </button></td>
            <td title={row.product?.name}>{row.product?.sku ?? "#" + row.product_id}</td><td>{row.location?.name ?? t("common.dash")}</td>
            <td>{movementLabel(row.kind, t, local)}</td><td>{delta(row.quantity_delta)}</td><td>{delta(row.reserved_delta)}</td>
            <td>{row.actor_name || row.actor?.name || t("common.system")}</td><td>{row.reason}</td><td>{refer(row)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!r.error && !r.loading && !rows.length && <p role="status">{local("No movements match these filters.", "Nessun movimento corrisponde ai filtri.")}</p>}
      <div className="crm-stock-balance-pager"><Paging data={r.data} page={page} loading={r.loading} onChange={reset}/></div>
      {selected && <section className="crm-stock-summary" aria-labelledby="warehouse-movement-summary">
        <h2 id="warehouse-movement-summary" className="crm-home-band">{local("Selected movement", "Movimento selezionato")} #{selected.id}</h2>
        <dl><div><dt>{t("products.colProduct")}</dt><dd>{selected.product?.name ?? t("common.dash")}</dd></div>
          <div><dt>{t("products.onHand")}</dt><dd>{selected.on_hand_after}</dd></div>
          <div><dt>{t("products.reserved")}</dt><dd>{selected.reserved_after}</dd></div>
          <div><dt>{local("Reversal", "Storno")}</dt><dd>{selected.reversal ? "#" + selected.reversal.id : t("common.dash")}</dd></div>
        </dl></section>}
      {dialog && <MovementDialog mode={dialog} locationId={location} onDismiss={() => showDialog(null)} onSaved={() => { showDialog(null); reset(); r.reload(); }}/>}
    </div>
  </InventoryOperationsFrame>;
}

function movementLabel(kind: string, t: (key: string) => string, local: (en: string, it: string) => string) {
  if (kind === "vista_allocation") return local("Vista allocation", "Allocazione Vista");
  if (kind === "vista_reservation") return local("Vista reservation", "Prenotazione Vista");
  if (kind === "vista_release") return local("Vista release", "Rilascio Vista");
  return t("movement." + kind);
}

function MovementDialog({ mode, locationId, onDismiss, onSaved }: { mode: "outgoing" | WarehouseMovement; locationId: string; onDismiss: () => void; onSaved: () => void }) {
  const { t, local, translateError } = useWarehouseStockLabels();
  const [search, setSearch] = useState("");
  const [choice, setChoice] = useState<WarehouseBalance | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const pendingLock = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const [review, setReview] = useState<Confirmed | null>(null);
  const outgoing = mode === "outgoing";
  const query = new URLSearchParams({ search: search.trim() });
  if (locationId) query.set("location_id", locationId);
  const results = useApiResource<Page<WarehouseBalance>>(outgoing && search.trim() ? "/warehouse/balances?" + query : null);
  const title = outgoing ? local("Record stock outgoing", "Registra scarico") : local("Reverse stock movement", "Storna movimento di magazzino");
  const options = (results.data?.data ?? []).filter(row => row.version > 0 && row.location?.active && row.available > 0);
  const canClose = !pending && !uncertain;
  function stage(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (reason.trim().length < 3) { setError(local("Enter a reason of at least 3 characters.", "Inserire una motivazione di almeno 3 caratteri.")); return; }
    const key = crypto.randomUUID();
    if (outgoing) {
      const units = Number(quantity);
      if (!choice || !choice.location_id || !Number.isSafeInteger(units) || units < 1 || units > Math.min(choice.available, 1000000)) {
        setError(local("Choose a product and enter a whole quantity within available stock.", "Scegliere un prodotto e inserire una quantità intera entro la disponibilità.")); return;
      }
      setReview({ path: "/products/" + choice.product_id + "/movements", key, label: (choice.product?.sku ?? "#"+choice.product_id) + " · " + choice.location?.name + " · " + delta(-units),
        body: { version: choice.version, reason: reason.trim(), kind: "adjustment", quantity: -units, location_id: choice.location_id } });
    } else if (mode.balance_version) {
      setReview({ path: "/stock-movements/" + mode.id + "/reverse", key,
        label: "#" + mode.id + " · " + (mode.product?.sku ?? "#" + mode.product_id) + " · " + mode.location?.name,
        body: { version: mode.balance_version, reason: reason.trim() } });
    }
  }
  async function post() {
    if (!review || pendingLock.current) return;
    pendingLock.current = true;
    setPending(true);
    setError("");
    try {
      await api.post(review.path, { ...review.body, creation_key: review.key });
      onSaved();
    } catch (e) {
      const definitelyRejected = e instanceof ApiError && [400, 401, 403, 404, 409, 419, 422].includes(e.status);
      setUncertain(!definitelyRejected);
      setError(e instanceof Error ? translateError(e.message) : local("Could not confirm this change.", "Impossibile confermare la modifica."));
      if (definitelyRejected && e.status === 409 && outgoing) {
        setReview(null);
        setChoice(null);
        results.reload();
      }
    } finally {
      pendingLock.current = false;
      setPending(false);
    }
  }
  return <Dialog open onOpenChange={open => { if (!open && canClose) onDismiss(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>
        {outgoing ? local("Use this only for manual stock changes. It does not create a sale or a transfer.", "Usare solo per variazioni manuali. Non crea vendite o trasferimenti.")
          : local("The original movement stays in the history. The reversal creates a new entry.", "Il movimento originale resta nello storico. Lo storno crea una nuova registrazione.")}
      </DialogDescription></DialogHeader>
      <form onSubmit={review ? event => { event.preventDefault(); void post(); } : stage}>
        <DialogBody className="crm-warehouse-dialog-body">
          {review ? <><strong>{local("Review before posting", "Verifica prima della registrazione")}</strong><p>{review.label}</p><p>{review.body.reason}</p></>
            : <>
              {outgoing && <>
                <label>{local("Find product", "Cerca prodotto")}<input className="crm-warehouse-input" autoComplete="off" maxLength={150} value={search}
                  onChange={e => { setSearch(e.target.value); setChoice(null); }}/></label>
                {results.error && <p role="alert">{translateError(results.error)}</p>}
                {results.loading && <CrmLoading label={t("products.loadingStockBalances")} />}
                <label>{local("Product and location", "Prodotto e sede")}<select className="crm-warehouse-input" required value={choice?.id ?? ""}
                  onChange={e => setChoice(options.find(row => String(row.id) === e.target.value) ?? null)}>
                    <option value="">{local("Select a stocked item", "Selezionare un articolo disponibile")}</option>
                    {options.map(row => <option key={row.id} value={row.id}>{row.product?.sku ?? "#" + row.product_id} · {row.product?.name} · {row.location?.name} · {row.available}</option>)}
                </select></label>
                {search.trim() && !results.loading && !options.length && <p>{local("No matching stock is available. Try a more specific code or another location.", "Nessuna giacenza disponibile. Provare un altro codice o sede.")}</p>}
                <label>{local("Quantity", "Quantità")}<input className="crm-warehouse-input" type="number" required min="1" max={choice ? Math.min(choice.available, 1000000) : 1000000}
                  value={quantity} onChange={e => setQuantity(e.target.value)}/></label>
              </>}
              <label>{t("common.reason")}<textarea className="crm-warehouse-input" required minLength={3} maxLength={2000} value={reason}
                onChange={e => setReason(e.target.value)}/></label>
            </>}
          {error && <p role="alert">{error}</p>}
          {uncertain && <p role="status">{local("The outcome was not confirmed. Retry to check the same request without creating a second movement.", "Esito non confermato. Riprovare con la stessa richiesta senza creare un secondo movimento.")}</p>}
        </DialogBody>
        <DialogFooter>
          {review && !uncertain && <button type="button" disabled={pending} onClick={() => setReview(null)}>{local("Back to edit", "Torna alla modifica")}</button>}
          <button type="button" disabled={!canClose} onClick={onDismiss}>{t("common.cancel")}</button>
          <button type="submit" disabled={pending}>{review ? (uncertain ? local("Retry same request", "Riprova la stessa richiesta") : local("Confirm posting", "Conferma registrazione")) : local("Review", "Verifica")}</button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
