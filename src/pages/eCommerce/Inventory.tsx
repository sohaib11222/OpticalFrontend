import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useRef, useState } from "react";
import { Barcode, FolderOpen, RefreshCw, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import SourceLinks from "@/pages/integrations/SourceLinks";
import { Paging } from "./catalog-shared";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import type { StockBalance, StockMovement } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import "./warehouse-stock.css";
import WarehouseBarcodeLookup from "./WarehouseBarcodeLookup";
import { warehouseRecordUrl } from "./warehouse-record";

export type WarehouseBalance = Omit<StockBalance, "product" | "location"> & {
  incoming: number;
  net_sold: number;
  last_purchase_at: string | null;
  last_sale_at: string | null;
  product?: Pick<NonNullable<StockBalance["product"]>, "id" | "name" | "sku" | "status" | "color" | "variation_attributes" | "low_stock_threshold"> & { max_stock_threshold: number | null };
  location?: { id: number; name: string; code: string; active: boolean };
};
export type StockFilters = { data: { categories: { id: number; name: string }[]; locations: { id: number; name: string; active: boolean }[] } };

export function useWarehouseStockLabels() {
  const ctx = useTranslation();
  return { ...ctx, local: (en: string, it: string) => ctx.language === "it" ? it : en };
}
export function warehouseDate(iso: string | null | undefined, language: string, zone?: string, time = false) {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(language === "it" ? "it-IT" : "en-GB", {
    dateStyle: "short", timeZone: zone || "UTC", ...(time ? { timeStyle: "short" } : {}),
  }).format(date);
}

export default function Inventory() {
  const { user } = useSession();
  const { t, local, language, translateError } = useWarehouseStockLabels();
  const [params, setParams] = useSearchParams();
  const low = params.get("low") === "1";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [barcodeLookup,setBarcodeLookup]=useState(false);
  const canStockRead = Boolean(user?.permissions.includes("stock.read"));
  const canOpenProduct = Boolean(user?.permissions.includes("products.read"));
  const canExport = canStockRead && Boolean(user?.permissions.includes("stock.export"));
  const canProcure = Boolean(user?.permissions.includes("procurement.read"));
  const mayCreateEntry = !!(user?.permissions.includes("stock.write") &&
    ((user.permissions.includes("stock.create") && user.permissions.includes("products.read")) ||
    (canProcure && user.permissions.includes("procurement.write") &&
      (!user.role?.startsWith("operator_") || user.permissions.includes("procurement.receive")))));
  const customPeriod = !!(from && to && from <= to);
  const invalidPeriod = !!(from || to) && !customPeriod;
  const query = new URLSearchParams({ search, page: String(page), low: low ? "1" : "0" });
  if (category) query.set("category_id", category);
  if (location) query.set("location_id", location);
  if (customPeriod) { query.set("from", from); query.set("to", to); }
  const r = useApiResource<Page<WarehouseBalance>>(canStockRead ? "/warehouse/balances?" + query : null);
  const filters = useApiResource<StockFilters>(canStockRead ? "/warehouse/stock-filters" : null);
  const rows = r.error ? [] : (r.data?.data ?? []);
  const selected = rows.find(row => row.id === selectedId) ?? rows[0];
  const history = useApiResource<Page<StockMovement & { actor_name?: string | null }>>(selected ? "/warehouse/movements?product_id=" + selected.product_id : null);
  const last = history.data?.data[0];
  const dash = t("common.dash");
  const resetPage = (next = 1) => { setPage(next); setSelectedId(null); };
  const changeLow = (value: string) => {
    resetPage();
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value === "low") next.set("low", "1"); else next.delete("low");
      return next;
    }, { replace: true });
  };
  const open = selected && canOpenProduct ? warehouseRecordUrl(selected.product_id) : null;
  const productHistory = selected ? "/warehouse/movements?product_id=" + selected.product_id + (selected.location_id ? "&location_id=" + selected.location_id : "") : "/warehouse/movements";
  const when = (date: string | null | undefined) => warehouseDate(date, language, user?.shop?.timezone) ?? dash;
  if (!canStockRead) return <p role="alert">{t("inventoryOps.noAccess")}</p>;
  const headers = [t("products.colSku"), t("products.colProduct"), local("Variant", "Variante"), t("inventoryOps.location"), t("common.status"),
    t("products.onHand"), local("Incoming", "In arrivo"), t("products.reserved"), t("products.availableLabel"), local("Net sold", "Venduto netto"),
    local("Min / max", "Min / max"), t("common.actions")];

  return <InventoryOperationsFrame current="balances" title={t("products.stockBalances")} subtitle={t("products.availableEquals")}
    actions={<>
      {mayCreateEntry && <Link to="/warehouse/entries?new=1" className="warehouse-entry-primary">{local("New Stock Entry", "Nuovo carico di magazzino")}</Link>}
      <Link to="/warehouse/entries">{local("Stock entries", "Carichi di magazzino")}</Link>
      <button type="button" onClick={() => searchInput.current?.focus()}><Search aria-hidden="true"/>{t("common.search")}</button>
      {canOpenProduct&&<button type="button" onClick={()=>setBarcodeLookup(true)}><Barcode aria-hidden="true"/>{local("Barcode lookup","Ricerca codice a barre")}</button>}
      {open ? <Link to={open}><FolderOpen aria-hidden="true"/>{local("Open product", "Apri prodotto")}</Link>
        : <button type="button" disabled><FolderOpen aria-hidden="true"/>{local("Open product", "Apri prodotto")}</button>}
      <Link to={productHistory}>{t("products.stockHistory")}</Link>
      <Link to="/inventory/operations?section=stock">{local("View batches", "Visualizza lotti")}</Link>
      {canProcure && <Link to="/inventory/operations?section=orders&warehouseReceive=1">{local("Stock receiving", "Carico merce")}</Link>}
      <button type="button" onClick={() => { r.reload(); filters.reload(); history.reload(); }} disabled={r.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button>
      {canExport && <OperationsWorkspace module="output-stock" compact />}
    </>}>
    <div className="crm-stock-balances">
      <div className="crm-stock-balance-filters" role="group" aria-label={local("Stock filters", "Filtri giacenze")}>
        <label><span>{t("products.searchInventory")}</span><input ref={searchInput} value={search}
          placeholder={local("Product name, SKU or barcode", "Nome, SKU o codice a barre")} maxLength={150}
          onChange={e => { setSearch(e.target.value); resetPage(); }} /></label>
        <label><span>{t("nav.categories")}</span><select value={category} onChange={e => { setCategory(e.target.value); resetPage(); }}>
          <option value="">{t("products.allCategories")}</option>
          {filters.data?.data.categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label><span>{t("inventoryOps.location")}</span><select value={location} onChange={e => { setLocation(e.target.value); resetPage(); }}>
          <option value="">{local("All locations", "Tutte le sedi")}</option>
          {filters.data?.data.locations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label><span>{t("products.inventoryFilter")}</span><select value={low ? "low" : "all"} onChange={e => changeLow(e.target.value)}>
          <option value="all">{t("products.allBalances")}</option><option value="low">{t("products.activeLowStock")}</option>
        </select></label>
        <label><span>{local("Net sold from", "Venduto netto dal")}</span><input type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); resetPage(); }}/></label>
        <label><span>{local("Net sold through", "Venduto netto al")}</span><input type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); resetPage(); }}/></label>
      </div>
      {invalidPeriod ? <p role="status">{local("Enter a valid pair of dates. Showing this month until both dates are valid.", "Inserire un intervallo valido. È mostrato il mese corrente finché le date non sono valide.")}</p>
        : <p className="crm-procurement-note">{local(
          `Net sold = quantities fulfilled minus units returned to stock (${customPeriod ? "selected period" : "this month"}). Incoming stock does not count as available.`,
          `Venduto netto = quantità evase meno unità rientrate in stock (${customPeriod ? "periodo selezionato" : "mese corrente"}). La merce in arrivo non è disponibile.`)}</p>}
      {filters.error && <p role="alert">{translateError(filters.error)}</p>}
      {r.error && <p role="alert">{translateError(r.error)}</p>}
      <div className="crm-loading-slot">{r.loading && <CrmLoading label={t("products.loadingStockBalances")} />}</div>
      <div className="crm-stock-balance-table crm-warehouse-wide-table" tabIndex={0} role="region" aria-label={t("products.stockBalances")}>
        <table aria-label={t("products.stockBalances")} aria-busy={r.loading}>
          <thead><tr>{headers.map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>
                {r.loading && !(rows.length) && <CrmLoadingRows columns={headers.length} rows={8} />}
            {rows.map(row => {
              const p = row.product;
              const variant = Object.values(p?.variation_attributes ?? {}).filter(Boolean).join(" / ") || p?.color || dash;
              return <tr key={row.id} className={selected?.id === row.id ? "is-selected" : undefined}>
                <td><button type="button" aria-pressed={selected?.id === row.id} onClick={() => setSelectedId(row.id)}>{p?.sku ?? "#" + row.product_id}</button></td>
                <td>{canOpenProduct ? <Link to={warehouseRecordUrl(row.product_id)}>{p?.name ?? dash}</Link> : p?.name ?? dash}</td>
                <td>{variant}</td><td>{row.location?.name ?? dash}</td><td>{p ? t("status." + p.status) : dash}</td>
                <td>{row.on_hand}</td><td>{row.incoming}</td><td>{row.reserved}</td>
                <td>{row.available}{p?.status === "active" && row.available <= p.low_stock_threshold ? " · " + t("products.lowBadge") : ""}</td>
                <td>{row.net_sold}</td><td>{p?.low_stock_threshold ?? dash} / {p?.max_stock_threshold ?? dash}</td>
                <td><Link to={"/warehouse/movements?product_id=" + row.product_id + (row.location_id ? "&location_id=" + row.location_id : "")}>{t("products.stockHistory")}</Link></td>
              </tr>;
            })}
            {!r.error && (!r.loading || rows.length > 0) && Array.from({ length: Math.max(0, 8 - rows.length) }, (_, i) => <tr key={"empty-" + i} aria-hidden="true">
              {headers.map(h => <td key={h}/>)}
            </tr>)}
          </tbody>
        </table>
      </div>
      {!r.error && !r.loading && rows.length === 0 && <p role="status">{t("products.noMatchingBalances")}</p>}
      <div className="crm-stock-balance-pager"><Paging data={r.data} page={page} loading={r.loading} onChange={resetPage} /></div>
      <section className="crm-stock-summary" aria-labelledby="stock-balance-selection">
        <h2 className="crm-home-band" id="stock-balance-selection">{local("Selected stock balance", "Giacenza selezionata")}</h2>
        <dl>
          <div><dt>{t("products.colSku")}</dt><dd>{selected?.product?.sku ?? dash}</dd></div>
          <div><dt>{t("inventoryOps.location")}</dt><dd>{selected?.location?.name ?? dash}</dd></div>
          <div><dt>{t("products.availableLabel")}</dt><dd>{selected?.available ?? dash}</dd></div>
          <div><dt>{t("products.reserved")}</dt><dd>{selected?.reserved ?? dash}</dd></div>
          <div><dt>{local("Last purchase receipt", "Ultimo carico da acquisto")}</dt><dd>{when(selected?.last_purchase_at)}</dd></div>
          <div><dt>{local("Last sale", "Ultima vendita")}</dt><dd>{when(selected?.last_sale_at)}</dd></div>
        </dl>

        {selected && <>
          <h3 className="crm-home-band">{local("Latest movement for this product (all locations)", "Ultimo movimento del prodotto (tutte le sedi)")}</h3>
          {history.error ? <p role="alert">{translateError(history.error)}</p> :
            history.loading ? <CrmLoading label={t("products.loadingStockHistory")} /> :
            last ? <dl>
              <div><dt>{t("products.colMovement")}</dt><dd>{t("movement." + last.kind)}</dd></div>
              <div><dt>{t("products.colQuantityChange")}</dt><dd>{last.quantity_delta}</dd></div>
              <div><dt>{t("common.reason")}</dt><dd>{last.reason || dash}</dd></div>
              <div><dt>{t("common.actor")}</dt><dd>{last.actor_name || last.actor?.name || t("common.system")}</dd></div>
            </dl> : <p className="crm-procurement-note">{local("No movements recorded.", "Nessun movimento registrato.")}</p>}
        </>}
      </section>
      <div className="crm-stock-source"><SourceLinks kind="products" /></div>
      {canOpenProduct&&<WarehouseBarcodeLookup open={barcodeLookup} onClose={()=>setBarcodeLookup(false)}/>}
    </div>
  </InventoryOperationsFrame>;
}
