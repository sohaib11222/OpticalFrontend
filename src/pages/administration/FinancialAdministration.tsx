import { CrmLoading } from "@/components/ui/crm-loading";
import { useId, useRef, useState, type ReactNode } from "react";
import { CsvDateRangeDialog } from "@/components/crm-csv-export";
import { Link, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";
import type { Page } from "../../../../contracts/customers";
import { FiscalDocuments, ComplianceRegister } from "./FiscalCompliancePanels";
import "./financial-administration-desktop.css";
import "./administration-documents-workspace.css";

type Supplier = { id: number; code: string; name: string };
type Payable = { id: number; supplier_invoice_id?:number|null; supplier_id?: number | null; reference: string; invoice_number?: string | null; amount_minor: number; currency: string; price_decimals: number; due_on: string; status: string; version: number; supplier?: Supplier | null; summary?: { paid_minor: number; balance_minor: number; effective_status: string } };
type CashMovement = { id: number; kind: string; direction: "in" | "out"; method: string; amount_minor: number; currency: string; price_decimals: number; occurred_on: string; reference?: string | null; reason: string };
const today = () => new Date().toISOString().slice(0, 10);
const methods = ["bank_transfer", "cash", "card", "other"];
const emptyPayable = () => ({ supplier_id: "", reference: "", invoice_number: "", amount: "", due_on: today(), notes: "" });
const emptyPayment = () => ({ amount: "", method: "bank_transfer", paid_on: today(), reference: "" });
const emptyMovement = () => ({ kind: "daily_receipt", direction: "in", method: "cash", amount: "", occurred_on: today(), reference: "", reason: "" });

export default function FinancialAdministration() {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const l=(en:string,it:string)=>language==="it"?it:en;
  const [params] = useSearchParams();
  const canFinance = user?.permissions.includes("financial.accounting") === true;
  const accounting = canFinance && user?.permissions.includes("accounting.read");
  const fiscal = canFinance && user?.permissions.includes("fiscal.read");
  const compliance = canFinance && user?.permissions.includes("compliance.read");
  if (!accounting && !fiscal && !compliance) return <section className="crm-finance-desk"><h1>{t("admin.title")}</h1><p role="alert">{t("admin.noAccess")}</p></section>;
  const requested=params.get("tab");
  const active = requested === "fiscal" && fiscal ? "fiscal" : requested === "compliance" && compliance ? "compliance" : accounting ? (requested === "cash" ? "cash" : "payables") : fiscal ? "fiscal" : "compliance";
  return <Tabs defaultValue={active} className="crm-finance-desk">
    <div className="adm-landing-heading"><h1>{t("admin.title")}</h1>{accounting && <div className="adm-entry-commands"><Link className="fa-command fa-primary" to="/administration/documents">{l("Documents","Documenti")}</Link>{user?.permissions.includes("financial.cost") && <Link className="fa-command fa-primary" to="/administration/supplier-schedule">{l("Supplier payment schedule","Scadenzario fornitori")}</Link>}</div>}</div>
    <TabsList className="fa-tabs" aria-label={t("admin.title")}>
      <TabsTrigger value="payables" disabled={!accounting}>{t("admin.payables")}</TabsTrigger>
      <TabsTrigger value="cash" disabled={!accounting}>{t("admin.cashBank")}</TabsTrigger>
      <TabsTrigger value="fiscal" disabled={!fiscal}>{t("admin.fiscal")}</TabsTrigger>
      <TabsTrigger value="compliance" disabled={!compliance}>{t("admin.compliance")}</TabsTrigger>
    </TabsList>
    {accounting && <TabsContent value="payables"><Payables /></TabsContent>}
    {accounting && <TabsContent value="cash"><CashAndBank /></TabsContent>}
    {fiscal && <TabsContent value="fiscal"><FiscalDocuments /></TabsContent>}
    {compliance && <TabsContent value="compliance"><ComplianceRegister /></TabsContent>}
  </Tabs>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return <section className="fa-panel" aria-labelledby={id}><h2 id={id}>{title}</h2>{children}</section>;
}
function Field({ label, value, onChange, type = "text", max }: { label: string; value: string; onChange: (value: string) => void; type?: string; max?: number }) {
  return <label className="fa-field"><span>{label}</span><input maxLength={max} type={type} step={type === "number" ? "any" : undefined} value={value} onChange={e => onChange(e.target.value)} /></label>;
}
function Choice({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: readonly (readonly [string, string])[] }) {
  return <label className="fa-field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
}
function Summary({ values }: { values: readonly (readonly [string, ReactNode])[] }) {
  return <dl className="fa-summary">{values.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value ?? "—"}</dd></div>)}</dl>;
}
function ResourceState({ resource, empty }: { resource: { loading: boolean; error: string; reload: () => void }; empty?: string }) {
  const { t, translateError } = useTranslation();
  return <>
    {resource.loading && <CrmLoading label={t("common.loadingEllipsis")} />}
    {resource.error && <div className="fa-message" role="alert">{translateError(resource.error)} <button type="button" className="fa-command" onClick={resource.reload}>{t("common.retry")}</button></div>}
    {!resource.loading && !resource.error && empty && <p className="fa-message">{empty}</p>}
  </>;
}
function useFinanceFormat() {
  const { language, formatDate } = useTranslation();
  return { formatDate, money: (record: { amount_minor: number; currency: string; price_decimals: number }, minor = record.amount_minor) => new Intl.NumberFormat(language === "it" ? "it-IT" : "en-GB", { style: "currency", currency: record.currency }).format(minor / 10 ** record.price_decimals) };
}

function Payables() {
  const { user } = useSession();
  const { t, translateError,language } = useTranslation();
  const { money, formatDate } = useFinanceFormat();
  const write = Boolean(user?.permissions.includes("accounting.write"));
  const list = useApiResource<Page<Payable>>("/administration/payables");
  const suppliers = useApiResource<Page<Supplier>>(write && user?.permissions.includes("suppliers.read") ? "/suppliers?active=1" : null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const rows = list.data?.data ?? [];
  const activeId = selectedId ?? rows[0]?.id ?? null;
  const selected = useApiResource<{ data: Payable }>(activeId === null ? null : `/administration/payables/${activeId}`);
  const [draft, setDraft] = useState(emptyPayable);
  const [payment, setPayment] = useState(emptyPayment);
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const paymentOpener = useRef<HTMLButtonElement | null>(null);
  const register = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const detail = selected.data?.data;
  const entry = detail ?? rows.find(p => p.id === activeId);
  const start = (id: number) => { if (!busy) setSelectedId(id); };
  const beginPayment = (id: number, opener: HTMLButtonElement) => {
    if (busy || !write || rows.find(p=>p.id===id)?.supplier_invoice_id) return;
    paymentOpener.current = opener;
    setSelectedId(id);
    setPayment(emptyPayment());
    setPaymentError("");
    if (id === activeId) selected.reload();
    setPaying(true);
  };
  const closePayment = () => setPaying(false);

  async function save() {
    if (!write || busy || list.loading || !draft.reference || !draft.amount || !draft.due_on) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.post<{ data: Payable }>("/administration/payables", {
        ...draft, supplier_id: draft.supplier_id ? Number(draft.supplier_id) : null,
        invoice_number: draft.invoice_number || null, notes: draft.notes || null, creation_key: crypto.randomUUID(),
      });
      setSelectedId(data.id); setDraft(emptyPayable()); list.reload(); toast.success(t("admin.payableRecorded"));
    } catch (cause) {
      setError(cause instanceof Error ? translateError(cause.message) : t("admin.payableFailed"));
    } finally { setBusy(false); }
  }
  const payableNow = Boolean(detail?.summary && !detail.supplier_invoice_id && detail.summary.balance_minor > 0 && detail.summary.effective_status !== "void");
  async function recordPayment() {
    if (!paying || !write || !detail || !payableNow || !payment.amount || !payment.paid_on || busy || selected.loading || selected.error) return;
    setBusy(true); setPaymentError("");
    try {
      await api.post(`/administration/payables/${detail.id}/payments`, {
        ...payment, version: detail.version, reference: payment.reference || null, creation_key: crypto.randomUUID(),
      });
      closePayment(); list.reload(); selected.reload(); toast.success(t("admin.paymentRecorded"));
    } catch (cause) {
      setPaymentError(cause instanceof Error ? translateError(cause.message) : t("admin.paymentFailed"));
      selected.reload();
    } finally { setBusy(false); }
  }
  // Only the detail endpoint includes the server-calculated payment status.
  const status = (p: Payable) => p.summary || p.status === "void" ? t(`admin.status.${p.summary?.effective_status ?? p.status}`) : "—";
  return <div className="fa-grid">
    <div className="fa-left">
      <Panel title={t("admin.desktop.payablesRegister")}>
        <Summary values={[
          [t("admin.desktop.supplier"), entry ? (entry.supplier?.name ?? t("admin.unassignedSupplier")) : null],
          [t("admin.reference"), entry?.reference], [t("admin.invoice"), entry?.invoice_number],
          [t("admin.desktop.remaining"), entry?.summary ? money(entry, entry.summary.balance_minor) : null],
          [t("admin.due"), entry ? formatDate(entry.due_on) : null],
          [t("common.status"), entry ? status(entry) : null],
        ]} />
        <ResourceState resource={selected} />
      </Panel>
      <Panel title={t("admin.payableTitle")}>
        <ResourceState resource={list} empty={!rows.length ? t("admin.noPayables") : undefined} />
        {rows.length > 0 && <div ref={register} className="fa-table-scroll" tabIndex={0} aria-label={t("admin.payables")}>
          <table aria-label={t("admin.payables")}><thead><tr>
            <th>{t("admin.due")}</th><th>{t("admin.supplierReference")}</th><th>{t("admin.invoice")}</th><th className="fa-money">{t("admin.totalAmount")}</th><th>{t("common.status")}</th><th>{t("common.actions")}</th>
          </tr></thead><tbody>{rows.map(p => {
            const record = p.id === detail?.id ? detail : p;
            return <tr key={p.id} data-selected={p.id === activeId}>
              <td>{formatDate(p.due_on)}</td>
              <td><button type="button" className="fa-record" aria-pressed={p.id === activeId} disabled={busy} onClick={() => start(p.id)}>{p.reference}</button><small>{p.supplier?.name ?? t("admin.unassignedSupplier")}</small></td>
              <td>{p.invoice_number ?? "—"}</td><td className="fa-money">{money(p)}</td><td>{status(record)}</td>
              <td>{record.supplier_invoice_id ? (user?.permissions.includes("financial.cost") && <Link className="fa-command" to={`/administration/documents?type=purchase_invoice&invoice=${record.supplier_invoice_id}`}>{language==="it"?"Apri fattura":"Open invoice"}</Link>) : write && record.status !== "void" && (record.summary?.balance_minor ?? record.amount_minor) > 0 && <button className="fa-command" type="button" disabled={busy || list.loading} onClick={event => beginPayment(p.id, event.currentTarget)}>{t("admin.pay")}</button>}</td>
            </tr>;
          })}</tbody></table>
        </div>}
      </Panel>
    </div>
    {write && <Panel title={t("admin.addPayable")}>
      <div className="fa-right">
        {error && <p role="alert" className="fa-error">{error}</p>}
        <form onSubmit={event => { event.preventDefault(); void save(); }}><fieldset disabled={busy || list.loading}>
          <Choice label={t("admin.supplierOptional")} value={draft.supplier_id} onChange={supplier_id => setDraft(v => ({ ...v, supplier_id }))} options={[["", t("admin.unassignedSupplier")], ...(suppliers.data?.data ?? []).map(s => [String(s.id), s.name + " · " + s.code] as const)]} />
          {suppliers.error && <ResourceState resource={suppliers} />}
          <Field label={t("admin.referenceDescription")} max={120} value={draft.reference} onChange={reference => setDraft(v => ({ ...v, reference }))} />
          <Field label={t("admin.supplierInvoice")} max={100} value={draft.invoice_number} onChange={invoice_number => setDraft(v => ({ ...v, invoice_number }))} />
          <Field label={t("admin.amount")} type="number" value={draft.amount} onChange={amount => setDraft(v => ({ ...v, amount }))} />
          <Field label={t("admin.due")} type="date" value={draft.due_on} onChange={due_on => setDraft(v => ({ ...v, due_on }))} />
          <label className="fa-field"><span>{t("admin.desktop.notes")}</span><textarea rows={2} maxLength={4000} value={draft.notes} onChange={e => setDraft(v => ({ ...v, notes: e.target.value }))} /></label>
          <button className="fa-command fa-primary" type="submit" disabled={!draft.reference || !draft.amount || !draft.due_on}>{t("admin.addPayable")}</button>
        </fieldset></form>
      </div>
    </Panel>}
    <Dialog open={write && paying} onOpenChange={open => { if (!open && !busy) closePayment(); }}>
      <DialogContent
        className="crm-payable-payment-modal sm:max-w-lg"
        onCloseAutoFocus={event => {
          event.preventDefault();
          const opener = paymentOpener.current;
          if (opener?.isConnected && !opener.disabled) opener.focus();
          else register.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("admin.recordPayment", { reference: entry?.reference ?? "-" })}</DialogTitle>
          <DialogDescription>{t("admin.desktop.remaining")}: {detail?.summary ? money(detail, detail.summary.balance_minor) : "-"}</DialogDescription>
        </DialogHeader>
        <form onSubmit={event => { event.preventDefault(); void recordPayment(); }} aria-busy={busy || selected.loading}>
          <DialogBody className="crm-payable-payment-body">
            <ResourceState resource={selected} />
            {paymentError && <p role="alert" className="crm-payable-payment-error">{paymentError}</p>}
            {detail && !payableNow && !selected.loading && <p role="status">{t("admin.desktop.noBalance")}</p>}
            <fieldset disabled={busy || !payableNow || selected.loading || Boolean(selected.error)}>
              <Field label={t("admin.amount")} type="number" value={payment.amount} onChange={amount => setPayment(v => ({ ...v, amount }))} />
              <Choice label={t("admin.method")} value={payment.method} onChange={method => setPayment(v => ({ ...v, method }))} options={methods.map(v => [v, t(`cart.method.${v}`)])} />
              <Field label={t("admin.paymentDate")} type="date" value={payment.paid_on} onChange={paid_on => setPayment(v => ({ ...v, paid_on }))} />
              <Field label={t("admin.reference")} max={150} value={payment.reference} onChange={reference => setPayment(v => ({ ...v, reference }))} />
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" type="button" disabled={busy} onClick={closePayment}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={busy || !payableNow || selected.loading || Boolean(selected.error) || !payment.amount || !payment.paid_on}>{t("admin.postPayment")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}

function CashAndBank() {
  const { user } = useSession();
  const { money, formatDate } = useFinanceFormat();
  const { t, translateError } = useTranslation();
  const write = Boolean(user?.permissions.includes("accounting.write"));
  const canExport = Boolean(user?.permissions.includes("accounting.export"));
  const cash = useApiResource<Page<CashMovement>>("/administration/cash-movements");
  const [draft, setDraft] = useState(emptyMovement);
  const [dateRange, setDateRange] = useState(() => ({ from: today().slice(0, 8) + "01", to: today() }));
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rows = cash.data?.data ?? [];
  const selected = rows.find(row => row.id === selectedId) ?? rows[0];
  const kind = (m: CashMovement) => t(`admin.kind.${m.kind}`);
  async function save() {
    if (!write || busy || cash.loading || !draft.amount || !draft.reason) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.post<{ data: CashMovement }>("/administration/cash-movements", {
        ...draft, reference: draft.reference || null, creation_key: crypto.randomUUID(),
      });
      setSelectedId(data.id); setDraft(emptyMovement()); cash.reload(); toast.success(t("admin.cashRecorded"));
    } catch (cause) {
      setError(cause instanceof Error ? translateError(cause.message) : t("admin.cashFailed"));
    } finally { setBusy(false); }
  }
  async function exportCsv() {
    if (!canExport || busy || exporting || !dateRange.from || !dateRange.to || dateRange.to < dateRange.from) return;
    setExporting(true); setExportError("");
    const { from, to } = dateRange;
    try {
      const response = await api.download(`/administration/accountant-export?${new URLSearchParams({ from, to })}`);
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.message || t("admin.exportFailed"));
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url; link.download = `accountant-${from}-${to}.csv`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportOpen(false);
    } catch (cause) {
      setExportError(cause instanceof Error ? translateError(cause.message) : t("admin.exportFailed"));
    } finally { setExporting(false); }
  }
  return <div className="fa-grid">
    <div className="fa-left">
      <Panel title={t("admin.desktop.cashRegister")}>
        <Summary values={[
          [t("admin.date"), selected ? formatDate(selected.occurred_on) : null],
          [t("admin.type"), selected ? kind(selected) : null],
          [t("admin.direction"), selected ? t(`admin.direction.${selected.direction}`) : null],
          [t("admin.method"), selected ? t(`cart.method.${selected.method}`) : null],
          [t("admin.amount"), selected ? money(selected) : null], [t("admin.reference"), selected?.reference],
        ]} />
      </Panel>
      <Panel title={t("admin.cashTitle")}>
        <ResourceState resource={cash} empty={!rows.length ? t("admin.desktop.noCash") : undefined} />
        {rows.length > 0 && <div className="fa-table-scroll" tabIndex={0} aria-label={t("admin.desktop.cashRegister")}><table aria-label={t("admin.desktop.cashRegister")}>
          <thead><tr><th>{t("admin.date")}</th><th>{t("admin.type")}</th><th>{t("admin.method")}</th><th>{t("admin.referenceReason")}</th><th className="fa-money">{t("admin.amount")}</th></tr></thead>
          <tbody>{rows.map(m => <tr key={m.id} data-selected={m.id === selected?.id}>
            <td>{formatDate(m.occurred_on)}</td><td>{t(`admin.direction.short.${m.direction}`)} · {kind(m)}</td><td>{t(`cart.method.${m.method}`)}</td>
            <td><button type="button" className="fa-record" aria-pressed={m.id === selected?.id} onClick={() => setSelectedId(m.id)}>{m.reference || m.reason}</button>{m.reference && <small>{m.reason}</small>}</td>
            <td className="fa-money" data-out={m.direction === "out"}>{m.direction === "out" ? "−" : "+"}{money(m)}</td>
          </tr>)}</tbody>
        </table></div>}
      </Panel>
    </div>
    {(write || canExport) && <Panel title={write ? t("admin.recordMovement") : t("common.actions")}>
      <div className="fa-right">
        {error && <p role="alert" className="fa-error">{error}</p>}
          {write && <form onSubmit={event => { event.preventDefault(); void save(); }}><fieldset disabled={busy || cash.loading}>
            <Choice label={t("admin.kind")} value={draft.kind} onChange={kind => setDraft(v => ({ ...v, kind }))} options={["daily_receipt", "bank_movement", "expense", "adjustment"].map(v => [v, t(`admin.kind.${v}`)])} />
            <Choice label={t("admin.direction")} value={draft.direction} onChange={direction => setDraft(v => ({ ...v, direction }))} options={["in", "out"].map(v => [v, t(`admin.direction.${v}`)])} />
            <Choice label={t("admin.method")} value={draft.method} onChange={method => setDraft(v => ({ ...v, method }))} options={methods.map(v => [v, t(`cart.method.${v}`)])} />
            <Field label={t("admin.amount")} type="number" value={draft.amount} onChange={amount => setDraft(v => ({ ...v, amount }))} />
            <Field label={t("admin.date")} type="date" value={draft.occurred_on} onChange={occurred_on => setDraft(v => ({ ...v, occurred_on }))} />
            <Field label={t("admin.reference")} max={150} value={draft.reference} onChange={reference => setDraft(v => ({ ...v, reference }))} />
            <Field label={t("admin.reason")} max={2000} value={draft.reason} onChange={reason => setDraft(v => ({ ...v, reason }))} />
            <button className="fa-command fa-primary" type="submit" disabled={!draft.amount || !draft.reason || !draft.occurred_on}>{t("admin.recordMovement")}</button>
          </fieldset></form>}
          {canExport && <CsvDateRangeDialog
            title={t("admin.exportCsv")} caption={t("admin.exportCsv")}
            cancelLabel={t("common.cancel")} busyLabel={t("common.loading")}
            fromLabel={t("admin.exportFrom")} toLabel={t("admin.exportTo")}
            from={dateRange.from} to={dateRange.to} toRequired
            onFrom={(from) => { setDateRange((current) => ({ ...current, from })); setExportError(""); }}
            onTo={(to) => { setDateRange((current) => ({ ...current, to })); setExportError(""); }}
            busy={exporting} triggerDisabled={busy || cash.loading}
            submitDisabled={!dateRange.from || !dateRange.to || dateRange.to < dateRange.from}
            error={dateRange.to && dateRange.to < dateRange.from ? t("admin.desktop.invalidDates") : exportError}
            open={exportOpen}
            onOpenChange={(open) => {
              setExportError("");
              if (open) setDateRange({ from: today().slice(0, 8) + "01", to: today() });
              setExportOpen(open);
            }}
            onSubmit={() => void exportCsv()}
          />}
      </div>
    </Panel>}
  </div>;
}
