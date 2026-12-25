import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { ActionConfirmation } from "@/components/ui/action-confirmation";
import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle, RefreshCw, Unplug, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { ApiError } from "../../../../contracts/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Page } from "../../../../contracts/customers";
import { displayVistaValue, type VistaStatus, type VistaRecord } from "../../../../contracts/vista";
import { VistaSignIn } from "./VistaAuth";
import VistaInventoryHealth from "./VistaInventoryHealth";
import { useTranslation } from "@/i18n";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./vista-workspace.css";

type IdentityFix = {
  id: number; name: string; email: string | null;
  first_name: string; last_name: string; missing_fields: string[];
};
type IdentityDraft = Pick<IdentityFix, "first_name" | "last_name">;
const columnsByKind = {
  products: ["name", "sku", "product_type", "price", "currency", "stock_quantity", "stock_status", "visible"],
  orders: ["order_number", "customer_id", "status", "payment_status", "total", "currency"],
  customers: ["name", "email", "phone"],
} as const;
const kinds = ["products", "orders", "customers"] as const;
type Kind = typeof kinds[number];
type View = "connection" | "health" | Kind;
function isKind(value: string | null): value is Kind { return kinds.some((kind) => kind === value); }
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="crm-vista-field"><span>{label}</span>{children}</label>;
}
function Readout({ label, children }: { label: string; children: ReactNode }) {
  return <div className="crm-vista-field"><span>{label}</span><strong>{children}</strong></div>;
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="crm-vista-panel"><h2 className="crm-home-band">{title}</h2><div>{children}</div></section>;
}

export default function VistaPage() {
  const { user } = useSession();
  const { t, translateError, language, formatDateTime } = useTranslation();
  const local = (en: string, it: string) => language === "it" ? it : en;
  const can = (permission: string) => !!user?.permissions.includes(permission);
  const recordLinks = kinds.filter((kind) => can(`${kind}.read`));
  const q = useApiResource<VistaStatus>(can("integrations.read") ? "/integrations/vista" : null);
  const connection = q.data?.data.connection;
  const connected = !!connection && connection.status !== "disconnected";
  const canConnect = !!q.data?.data.enabled && can("integrations.write");
  const [params, setParams] = useSearchParams();
  const source = params.get("source");
  const view: View = isKind(source) && recordLinks.includes(source) ? source : source === "health" && connected ? "health" : "connection";
  const kind = isKind(view) ? view : null;
  const canImport = connected && kind === "customers" && can("imports.write") && can("customers.write");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [selectedCustomers, setSelectedCustomers] = useState<number[]>([]);
  const [identityFixes, setIdentityFixes] = useState<IdentityFix[]>([]);
  const [editingIdentity, setEditingIdentity] = useState<IdentityFix | null>(null);
  const [identityDrafts, setIdentityDrafts] = useState<Record<number, IdentityDraft>>({});
  const [batch, setBatch] = useState<number | null>(null);
  const [detail, setDetail] = useState<VistaRecord | null>(null);
  const rows = useApiResource<Page<VistaRecord>>(kind && can("integrations.read")
    ? `/integrations/vista/records/${kind}?` + new URLSearchParams({ page: String(page), search }) : null);
  const { reload: reloadConnection, loading: loadingConnection } = q;
  const { reload: reloadRecords, loading: loadingRecords } = rows;
  const tableRows = rows.data?.data ?? [];
  const columns = kind ? columnsByKind[kind] : [];

  function resetSelection() {
    setSelectedCustomers([]); setIdentityFixes([]); setEditingIdentity(null); setIdentityDrafts({});
  }

  useEffect(() => { resetSelection(); setDetail(null); }, [view, page, search]);

  useEffect(() => {
    if (!user?.permissions.includes("integrations.read") || loadingConnection || loadingRecords) return;
    const timeout = setTimeout(() => {
      reloadConnection();
      if (kind) reloadRecords();
    }, 10000);
    return () => clearTimeout(timeout);
  }, [q.data, reloadConnection, reloadRecords, loadingConnection, loadingRecords, kind, user]);

  function choose(next: View) {
    setPage(1);
    setError("");
    const updated = new URLSearchParams(params);
    if (next === "connection") updated.delete("source"); else updated.set("source", next);
    setParams(updated);
  }

  function refresh() {
    reloadConnection();
    if (kind) reloadRecords();
  }

  async function disconnect() {
    if (busy || !canConnect || !connected) return;
    setBusy(true); setError("");
    try {
      await api.post("/integrations/vista/disconnect");
      setConfirmDisconnect(false);
      refresh();
    } catch (cause) {
      setError(translateError(cause instanceof Error ? cause.message : t("vista.actionFailed")));
    } finally { setConfirmDisconnect(false); setBusy(false); }
  }

  async function importCustomers() {
    if (busy || !canImport || !selectedCustomers.length) return;
    setBusy(true); setError("");
    const choices = selectedCustomers
      .filter((id) => tableRows.some((row) => row.id === id))
      .map((id) => ({ id, first_name: identityDrafts[id]?.first_name, last_name: identityDrafts[id]?.last_name }));
    if (!choices.length) { setBusy(false); resetSelection(); return; }
    try {
      const preflight = await api.post<{ data: { needs_attention: IdentityFix[] } }>("/integrations/vista/customer-imports/requirements", { rows: choices });
      if (preflight.data.needs_attention.length) {
        setIdentityFixes(preflight.data.needs_attention); toast.warning(t("vista.customerDetailsNeeded")); return;
      }
      const result = await api.post<{ data: { id: number } }>("/integrations/vista/customer-imports", { automatic: true, rows: choices });
      setBatch(result.data.id); resetSelection(); toast.success(t("vista.customerImportStarted"));
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "vista_customer_details_required") {
        const info = cause.data as { needs_attention?: IdentityFix[] } | undefined;
        if (info?.needs_attention?.length) {
          setIdentityFixes(info.needs_attention); toast.warning(t("vista.customerDetailsNeeded")); return;
        }
      }
      setError(translateError(cause instanceof Error ? cause.message : t("vista.actionFailed")));
    } finally { setBusy(false); }
  }
  function saveIdentityFix(fix: IdentityFix, draft: IdentityDraft) {
    setIdentityDrafts((current) => ({ ...current, [fix.id]: draft }));
    setEditingIdentity(null);
  }
  const viewNames: Record<View, string> = {
    connection: local("Connection", "Connessione"),
    products: t("vista.products"), orders: t("vista.orders"),
    customers: local("Contacts", "Contatti"), health: local("Inventory health", "Controllo scorte"),
  };
  const status = loadingConnection && !q.data ? t("vista.loadingConnection") : connected
    ? connection.status === "connected" ? local("Connected", "Connesso") : displayVistaValue(connection.status)
    : t("vista.notConnected");
  const currentPage = rows.data?.current_page ?? page;
  const lastPage = rows.data?.last_page ?? 1;
  const missingCorrections = identityFixes.some((fix) => !identityDrafts[fix.id]?.first_name || !identityDrafts[fix.id]?.last_name);

  return <div className="crm-home crm-vista-workspace">
    <div className="crm-home-workbench">
      <aside className="crm-home-side">
        <h2 className="crm-home-band">{t("vista.title")}</h2>
        <nav className="crm-home-side-links crm-vista-nav" aria-label={local("Vista Express sections", "Sezioni Vista Express")}>
          {(["connection", ...recordLinks, ...(connected ? ["health"] : [])] as View[]).map((entry) => <button key={entry} type="button" disabled={busy}
            aria-current={view === entry ? "page" : undefined} onClick={() => choose(entry)}>
            {viewNames[entry]}
          </button>)}
          {(can("integrations.read") || can("internal_warehouse.read")) && <Link to="/integrations/vista/internal-warehouse">{t("nav.internalWarehouse")}</Link>}
          {can("products.read") && <Link to="/products">{local("Publication (from product)", "Pubblicazione (dal prodotto)")}</Link>}
        </nav>
        <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
          <p>{user?.shop?.name ?? t("common.dash")}</p><p>{t(language === "it" ? "home.italian" : "home.english")}</p><p>{user?.shop?.timezone ?? "UTC"}</p>
        </section>
        {view === "health" ? <section className="crm-home-side-box"><h2 className="crm-home-band">{local("Integration", "Integrazione")}</h2>
          <p>{local("Seller snapshots", "Record del venditore")}</p><p>{local("Vista Express only", "Solo Vista Express")}</p>
        </section> : <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
          <button type="button" onClick={refresh} disabled={loadingConnection || loadingRecords || busy}>{t("home.refreshList")}</button>
        </section>}
      </aside>
      {view === "health" && connected ? <VistaInventoryHealth canWrite={can("integrations.write") && can("stock.write")} canReconcile={can("integrations.read") && can("stock.read")} /> : <>
      <section className="crm-home-center">
        <h1 className="crm-home-band">{t("vista.title")}<span aria-hidden="true"> / {viewNames[view]}</span></h1>
        <div className="crm-home-content crm-vista-content">
          {(q.error || error) && <p role="alert" className="crm-vista-alert">{error || translateError(q.error)}</p>}
          {view === "connection" && <>
            <div className="crm-vista-fields">
              <Readout label={t("common.status")}>{status}</Readout>
              <Readout label={t("vista.sellerConnection")}>{connected ? connection.store_name || t("vista.vistaStore", { id: connection.store_id }) : t("common.dash")}</Readout>
              <Readout label={t("home.shop")}>{user?.shop?.name ?? t("common.dash")}</Readout>
            </div>
            <Group title={t("vista.sellerConnection")}>
              <p>{connected ? t("vista.connectedDescription") : t("vista.connectDescription")}</p>
              {connected && <p>{t("vista.lastSync", { syncedAt: connection.synced_at ? formatDateTime(connection.synced_at) : t("common.dash"), expiresAt: connection.expires_at ? formatDateTime(connection.expires_at) : t("common.dash") })}</p>}
              {connected && connection.last_error && <p role="alert" className="crm-vista-alert">{translateError(connection.last_error)}</p>}
              {connected && q.data?.data.processing?.worker_active === false && <p role="status">{t("vista.workerUnavailable")}</p>}
              {connected && !connection.synced_at && <p role="status">{t("vista.initialSync")}</p>}
              {q.data && !q.data.data.enabled && <p role="status">{t("vista.notConfigured")}</p>}
            </Group>
            <Group title={local("Operational boundaries", "Limiti operativi")}><p>{t("vista.independentNote")}</p><p>{t("vista.publishNote")}</p></Group>
          </>}
          {kind && <>
            <div className="crm-vista-fields crm-vista-record-filters">
              <Field label={t("common.search")}><input type="search" aria-label={t("vista.searchPlaceholder")} placeholder={t("vista.searchPlaceholder")} maxLength={100}
                value={search} disabled={busy} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></Field>
              <Readout label={local("Source", "Origine")}>{t("vista.title")}</Readout>
              <Readout label={local("Records shown", "Record mostrati")}>{local("Seller snapshots", "Record del venditore")}</Readout>
            </div>
            <div className="crm-vista-summary">
              {canImport && selectedCustomers.length ? local(`${selectedCustomers.length} selected · Import checks the selected contacts first.`, `${selectedCustomers.length} selezionati · L’importazione verifica prima i contatti selezionati.`)
                : local("Vista Express seller records · Read only", "Record venditore Vista Express · Sola lettura")}
            </div>
            {rows.error && <p role="alert" className="crm-vista-alert">{translateError(rows.error)}</p>}
            <div className="crm-vista-table" tabIndex={0} aria-label={t("vista.recordsTitle")} role="region">
              {rows.loading && <CrmLoading label={t("vista.loadingRecords")} announcementOnly={!tableRows.length} />}
                <table aria-label={viewNames[kind]}>
                <thead><tr>
                  {canImport && <th scope="col"><input type="checkbox" aria-label={t("vista.selectAllCustomers")} disabled={busy || !tableRows.length}
                    checked={!!tableRows.length && tableRows.every((record) => selectedCustomers.includes(record.id))}
                    onChange={(event) => setSelectedCustomers(event.target.checked ? tableRows.map((record) => record.id) : [])} /></th>}
                  <th scope="col">{t("vista.colVistaId")}</th>
                  {columns.map((key) => <th scope="col" key={key}>{t("vista.field." + key)}</th>)}
                  <th scope="col">{t("vista.actions")}</th>
                </tr></thead>
                <tbody aria-busy={rows.loading}>
                  {rows.loading && !tableRows.length && <CrmLoadingRows columns={columns.length + (canImport ? 3 : 2)} rows={6} />}
                  {tableRows.map((record) => <tr key={record.id} className={selectedCustomers.includes(record.id) ? "is-selected" : undefined}>
                    {canImport && <td><input type="checkbox" aria-label={String(record.payload.name ?? record.id)} disabled={busy}
                      checked={selectedCustomers.includes(record.id)} onChange={(event) => setSelectedCustomers((current) => event.target.checked ? [...new Set([...current, record.id])] : current.filter((id) => id !== record.id))} /></td>}
                    <td>{record.remote_id}</td>
                    {columns.map((key) => <td key={key}>{displayVistaValue(record.payload[key])}</td>)}
                    <td><button className="crm-vista-button" type="button" onClick={() => setDetail(record)} disabled={busy}>{t("vista.details")}</button></td>
                  </tr>)}
                  {!rows.loading && !tableRows.length && !rows.error && <tr><td colSpan={columns.length + (canImport ? 3 : 2)}>{t("vista.noRecords")}</td></tr>}
                  {(!rows.loading || tableRows.length > 0) && Array.from({ length: Math.max(0, 6 - Math.max(tableRows.length, 1)) }, (_, index) => <tr key={`spacer-${index}`} aria-hidden="true">
                    {Array.from({ length: columns.length + (canImport ? 3 : 2) }, (__, cell) => <td key={cell}>&nbsp;</td>)}
                  </tr>)}
                </tbody>
              </table>
            </div>
            <div className="crm-vista-summary crm-vista-pager">
              <button type="button" className="crm-vista-button" disabled={page <= 1 || busy || rows.loading} onClick={() => setPage(page - 1)}>{t("vista.previous")}</button>
              <span>{t("vista.pageOf", { page: currentPage, total: lastPage })}</span>
              <button type="button" className="crm-vista-button" disabled={page >= lastPage || busy || rows.loading} onClick={() => setPage(page + 1)}>{t("vista.next")}</button>
            </div>
            <Group title={kind === "customers" ? local("Customer import", "Importazione clienti") : local("About this list", "Informazioni sull’elenco")}>
              <p>{kind === "customers"
                ? local("Only selected contacts are checked and sent through the existing customer import process. Duplicate or incomplete records require review.", "Solo i contatti selezionati sono verificati e inviati al processo di importazione esistente. I duplicati e le righe incomplete richiedono una revisione.")
                : t("vista.independentNote")}</p>
            </Group>
          </>}
          {batch && <Group title={t("vista.reviewCustomerImport")}>
            <p>{t("vista.customerImportResult")}</p><Link className="crm-vista-button" to={`/customer-imports/${batch}`}>{t("vista.viewImportResult")}</Link>
          </Group>}
        </div>
      </section>
      <aside className="crm-home-actions crm-vista-actions" aria-label={t("vista.actions")}>
        <h2 className="crm-home-band">{t("vista.actions")}</h2>
        {view === "connection" && canConnect && (connected
          ? <button type="button" disabled={busy} onClick={() => setConfirmDisconnect(true)}><Unplug aria-hidden="true" />{t("vista.disconnect")}</button>
          : <div className="crm-vista-connect"><VistaSignIn connect /></div>)}
        <button type="button" onClick={refresh} disabled={busy || loadingConnection || loadingRecords}><RefreshCw aria-hidden="true" />{t("common.refresh")}</button>
        {canImport && <button type="button" disabled={busy || !selectedCustomers.length || !rows.data} onClick={() => void importCustomers()}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <UsersRound aria-hidden="true" />}{t("vista.importCustomers", { count: selectedCustomers.length })}
        </button>}
      </aside>
      </>}
    </div>
    <ActionConfirmation open={confirmDisconnect} title={t("vista.disconnect")} description={t("vista.disconnectConfirm")} action={t("vista.disconnect")} danger busy={busy} onClose={() => setConfirmDisconnect(false)} onConfirm={() => void disconnect()} />
    <Dialog open={identityFixes.length > 0} onOpenChange={(open) => { if (!open && !busy) { setIdentityFixes([]); setEditingIdentity(null); } }}>
      <DialogContent className="crm-vista-dialog">
        <DialogHeader><DialogTitle className="crm-home-band">{t("vista.customerDetailsTitle")}</DialogTitle><DialogDescription>{t("vista.customerDetailsDescription")}</DialogDescription></DialogHeader>
        <div className="crm-vista-dialog-body">
          {error && <p role="alert" className="crm-vista-alert">{error}</p>}
          <div className="crm-vista-table">
            <table aria-label={local("Contacts needing identity review", "Contatti da verificare")}>
              <thead><tr><th scope="col">{viewNames.customers}</th><th scope="col">{t("vista.field.email")}</th><th scope="col">{t("common.status")}</th><th scope="col">{t("vista.actions")}</th></tr></thead>
              <tbody>{identityFixes.map((fix) => <tr key={fix.id} className={editingIdentity?.id === fix.id ? "is-selected" : undefined}>
                <td>{fix.name}</td><td>{fix.email || t("common.dash")}</td>
                <td>{identityDrafts[fix.id] ? local("Ready to check", "Pronto per la verifica") : t("vista.missingFields", { fields: fix.missing_fields.map((field) => t("vista." + field)).join(", ") })}</td>
                <td><button className="crm-vista-button" type="button" disabled={busy} onClick={() => setEditingIdentity({ ...fix, ...identityDrafts[fix.id] })}>{t("vista.fixCustomer")}</button></td>
              </tr>)}</tbody>
            </table>
          </div>
          {editingIdentity && <IdentityEditor key={editingIdentity.id} fix={editingIdentity} onSave={saveIdentityFix} onCancel={() => setEditingIdentity(null)} t={t} />}
          <div className="crm-vista-buttons">
            <button className="crm-vista-button" type="button" disabled={busy} onClick={() => { setIdentityFixes([]); setEditingIdentity(null); }}>{t("common.cancel")}</button>
            <button className="crm-vista-button primary" type="button" disabled={busy || !!editingIdentity || missingCorrections} onClick={() => void importCustomers()}>{t("vista.importCorrectedCustomers")}</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={!!detail} onOpenChange={(open) => { if (!open) setDetail(null); }}>
      <DialogContent className="crm-vista-dialog">
        <DialogHeader>
          <DialogTitle className="crm-home-band">{t("vista.viewTitle", { kind: detail && isKind(detail.kind) ? viewNames[detail.kind] : "", remoteId: detail?.remote_id ?? "" })}</DialogTitle>
          <DialogDescription>{t("vista.sourceInfo", { observedAt: detail?.observed_at ? formatDateTime(detail.observed_at) : "" })}</DialogDescription>
        </DialogHeader>
        <div className="crm-vista-dialog-body">
          <dl className="crm-vista-detail-fields">{Object.entries(detail?.payload ?? {}).map(([key, value]) => <div key={key}>
            <dt>{t("vista.field." + key)}</dt><dd>{displayVistaValue(value)}</dd>
          </div>)}</dl>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}

function IdentityEditor({ fix, onSave, onCancel, t }: {
  fix: IdentityFix; onSave: (fix: IdentityFix, draft: IdentityDraft) => void; onCancel: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const [firstName, setFirstName] = useState(fix.first_name);
  const [lastName, setLastName] = useState(fix.last_name);
  const canSave = !!firstName.trim() && !!lastName.trim();
  return <form className="crm-vista-panel" onSubmit={(event) => {
    event.preventDefault(); if (canSave) onSave(fix, { first_name: firstName.trim(), last_name: lastName.trim() });
  }}>
    <h3 className="crm-home-band">{t("vista.fixCustomer")} · {fix.name}</h3>
    <div className="crm-vista-editor">
      <div className="crm-vista-fields">
        <Field label={t("vista.first_name")}><input value={firstName} required maxLength={100} onChange={(event) => setFirstName(event.target.value)} /></Field>
        <Field label={t("vista.last_name")}><input value={lastName} required maxLength={100} onChange={(event) => setLastName(event.target.value)} /></Field>
      </div>
      <div className="crm-vista-buttons">
        <button className="crm-vista-button" type="button" onClick={onCancel}>{t("common.cancel")}</button>
        <button className="crm-vista-button primary" type="submit" disabled={!canSave}>{t("common.save")}</button>
      </div>
    </div>
  </form>;
}
