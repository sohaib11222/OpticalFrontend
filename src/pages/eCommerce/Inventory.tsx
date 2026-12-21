import { useRef, useState } from "react";
import { FolderOpen, RefreshCw, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import SourceLinks from "@/pages/integrations/SourceLinks";
import { Paging } from "./catalog-shared";
import { InventoryOperationsFrame } from "./InventoryOperationsFrame";
import { chooseStockBalance, filterStockPage, stockOptions } from "./stock-balances-workbench";
import type { StockBalance, StockMovement } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";

export default function Inventory() {
  const { user } = useSession();
  const { t, language, translateError } = useTranslation();
  const local = (en: string, it: string) => language === "it" ? it : en;
  const [params, setParams] = useSearchParams();
  const low = params.get("low") === "1";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const canStockRead = Boolean(user?.permissions.includes("stock.read"));
  const canOpenProduct = Boolean(user?.permissions.includes("products.read"));
  const canExport = canStockRead && Boolean(user?.permissions.includes("stock.export"));
  const r = useApiResource<Page<StockBalance>>(canStockRead ? "/inventory?" +
    new URLSearchParams({ search, page: String(page), low: low ? "1" : "0" }) : null);
  const pageRows = r.data?.data ?? [];
  const rows = filterStockPage(pageRows, category, location);
  const selected = r.error ? undefined : chooseStockBalance(rows, selectedId);
  const history = useApiResource<Page<StockMovement>>(selected ? "/products/" + selected.product_id + "/movements?page=1" : null);
  const last = history.error ? undefined : history.data?.data[0];
  const dash = t("common.dash");
  const categoryOptions = stockOptions(pageRows, "category");
  const locationOptions = stockOptions(pageRows, "location");
  const clearPageFilters = (next: number) => { setPage(next); setSelectedId(null); setCategory(""); setLocation(""); };
  const changeLow = (value: string) => {
    clearPageFilters(1);
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value === "low") next.set("low", "1"); else next.delete("low");
      return next;
    }, {replace:true});
  };
  const refresh = () => { r.reload(); if (selected) history.reload(); };
  const open = selected && canOpenProduct ? "/products/" + selected.product_id : null;
  if (!canStockRead) return <p role="alert">{t("inventoryOps.noAccess")}</p>;

  return <InventoryOperationsFrame current="balances" title={t("products.stockBalances")} subtitle={t("products.availableEquals")}
    actions={<>
      <button type="button" onClick={() => searchInput.current?.focus()}><Search aria-hidden="true"/>{t("common.search")}</button>
      {open ? <Link to={open}><FolderOpen aria-hidden="true"/>{t("products.stockHistory")}</Link>
        : <button type="button" disabled><FolderOpen aria-hidden="true"/>{t("products.stockHistory")}</button>}
      <button type="button" onClick={refresh} disabled={r.loading}><RefreshCw aria-hidden="true"/>{t("common.refresh")}</button>
      {canExport && <OperationsWorkspace module="output-stock" compact />}
    </>}>
    <div className="crm-stock-balances">
      <div className="crm-stock-balance-filters" role="group" aria-label={local("Stock filters", "Filtri giacenze")}>
        <label><span>{t("products.searchInventory")}</span><input ref={searchInput} value={search}
          placeholder={local("Product name or SKU", "Nome prodotto o SKU")} maxLength={150}
          onChange={e => { setSearch(e.target.value); clearPageFilters(1); }} /></label>
        <label><span>{t("nav.categories")}</span><select value={category} onChange={e => { setCategory(e.target.value); setSelectedId(null); }}>
          <option value="">{t("products.allCategories")}</option>
          {category && !categoryOptions.some(([id]) => String(id) === category) && <option value={category}>{local("Not on this page", "Non in questa pagina")}</option>}
          {categoryOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label><span>{t("inventoryOps.location")}</span><select value={location} onChange={e => { setLocation(e.target.value); setSelectedId(null); }}>
          <option value="">{local("All locations", "Tutte le sedi")}</option>
          {location && !locationOptions.some(([id]) => String(id) === location) && <option value={location}>{local("Not on this page", "Non in questa pagina")}</option>}
          {locationOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label><span>{t("products.inventoryFilter")}</span><select value={low ? "low" : "all"} onChange={e => changeLow(e.target.value)}>
          <option value="all">{t("products.allBalances")}</option><option value="low">{t("products.activeLowStock")}</option>
        </select></label>
      </div>
      <p className="crm-procurement-note">{local("Category and location filter the current results page.", "Categoria e sede filtrano solo la pagina corrente dei risultati.")}</p>
      {r.error && <p role="alert">{translateError(r.error)}</p>}
      {r.loading && <p role="status">{t("products.loadingStockBalances")}</p>}
      <div className="crm-stock-balance-table" tabIndex={0} role="region" aria-label={t("products.stockBalances")}>
        <table aria-label={t("products.stockBalances")}>
          <thead><tr>{[t("products.colSku"),t("products.colProduct"),local("Variant","Variante"),t("inventoryOps.location"),t("common.status"),
            t("products.onHand"),t("products.reserved"),t("products.availableLabel"),t("products.threshold"),t("common.actions")].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {!r.error && rows.map(row => {
              const p = row.product;
              const variant = Object.values(p?.variation_attributes ?? {}).filter(Boolean).join(" / ") || p?.color || dash;
              return <tr key={row.id} className={selected?.id === row.id ? "is-selected" : undefined}>
                <td><button type="button" aria-pressed={selected?.id === row.id} onClick={() => setSelectedId(row.id)}>{p?.sku ?? "#" + row.product_id}</button></td>
                <td>{canOpenProduct ? <Link to={"/products/" + row.product_id}>{p?.name ?? dash}</Link> : p?.name ?? dash}</td>
                <td>{variant}</td><td>{row.location?.name ?? dash}</td>
                <td>{p ? t("status." + p.status) : dash}</td>
                <td>{row.on_hand}</td><td>{row.reserved}</td><td>{row.available}{p && row.available <= p.low_stock_threshold ? " · " + t("products.lowBadge") : ""}</td>
                <td>{p?.low_stock_threshold ?? dash}</td>
                <td>{canOpenProduct && <Link to={"/products/" + row.product_id}>{t("products.stockHistory")}</Link>}</td>
              </tr>;
            })}
            {!r.error && !r.loading && Array.from({length:Math.max(0,8-rows.length)},(_,i)=><tr key={"empty-"+i} aria-hidden="true">
              {Array.from({length:10},(_,j)=><td key={j}/>)}
            </tr>)}
          </tbody>
        </table>
      </div>
      {!r.error && !r.loading && rows.length === 0 && <p role="status">{t("products.noMatchingBalances")}</p>}
      <div className="crm-stock-balance-pager"><Paging data={r.data} page={page} loading={r.loading} onChange={clearPageFilters} /></div>
      <section className="crm-stock-summary" aria-labelledby="stock-balance-selection">
        <h2 className="crm-home-band" id="stock-balance-selection">{local("Selected stock balance", "Giacenza selezionata")}</h2>
        <dl>
          <div><dt>{t("products.colSku")}</dt><dd>{selected?.product?.sku ?? dash}</dd></div>
          <div><dt>{t("inventoryOps.location")}</dt><dd>{selected?.location?.name ?? dash}</dd></div>
          <div><dt>{t("products.availableLabel")}</dt><dd>{selected?.available ?? dash}</dd></div>
          <div><dt>{t("products.reserved")}</dt><dd>{selected?.reserved ?? dash}</dd></div>
        </dl>
        {selected && <>
          <h3 className="crm-home-band">{local("Latest movement for this product (all locations)", "Ultimo movimento del prodotto (tutte le sedi)")}</h3>
          {history.error ? <p className="crm-procurement-note" role="alert">{translateError(history.error)}</p> :
            history.loading ? <p className="crm-procurement-note" role="status">{t("products.loadingStockHistory")}</p> :
            last ? <dl>
              <div><dt>{t("products.colMovement")}</dt><dd>{t("movement." + last.kind)}</dd></div>
              <div><dt>{t("products.colQuantityChange")}</dt><dd>{last.quantity_delta}</dd></div>
              <div><dt>{t("common.reason")}</dt><dd>{last.reason || dash}</dd></div>
              <div><dt>{t("common.actor")}</dt><dd>{last.actor?.name || dash}</dd></div>
            </dl> : <p className="crm-procurement-note">{local("No movements recorded.", "Nessun movimento registrato.")}</p>}
        </>}
      </section>
      <div className="crm-stock-source"><SourceLinks kind="products" /></div>
    </div>
  </InventoryOperationsFrame>;
}
