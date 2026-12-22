import { CrmLoading } from "@/components/ui/crm-loading";
import "./customer-desktop.css";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import CustomerSales from "./CustomerSales";
import CustomerCart from "./CustomerCart";
import CalendarPage from "@/pages/apps/CalendarPage";
import DocumentsPanel from "@/pages/documents/DocumentsPanel";
import OpticalCare from "@/pages/optical/OpticalCare";
import { OpticalClinicalSheet } from "@/pages/optical/OpticalClinicalSheet";
import { useCallback, useRef, useState } from "react";
import type { DraftSave } from "@/lib/customer-draft-save";
import { Link, useBlocker, useParams } from "react-router-dom";
import { Archive, ArchiveRestore, ArrowLeft, CalendarDays, Mail, Pencil, ShoppingCart } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Customer, CustomerEvent, Page } from "../../../../contracts/customers";
import CustomerWhatsApp from "./CustomerWhatsApp";
import { customerCellularE164 } from "@/lib/customer-cellular";
import { whatsappWebUrl } from "../../../../contracts/operations/shared";
import CustomerForm from "./CustomerForm";
import CustomerFamilyPanel from "./CustomerFamilyPanel";
import CustomerPrivacyPanel from "./CustomerPrivacyPanel";

const clinicalKinds = ["optometry", "examination", "contact_lens"] as const;
type ClinicalKind = (typeof clinicalKinds)[number];
const isClinical = (value: string): value is ClinicalKind => clinicalKinds.some((kind) => kind === value);
const clinicalNames: Record<ClinicalKind, string> = {
  optometry: "customers.tabOptometry",
  examination: "customers.tabVisualAnalysis",
  contact_lens: "customers.tabContactLenses",
};

function customerAge(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  const now = new Date();
  const age = now.getFullYear() - y - Number(now.getMonth() + 1 < m || now.getMonth() + 1 === m && now.getDate() < d);
  return age < 0 || !Number.isFinite(age) ? null : age;
}

/** The active customer does not leave this workbench when switching sections. */
export default function CustomerDetails({ customerId, embedded = false }: { customerId?: number; embedded?: boolean }) {
  const params = useParams();
  const id = String(customerId ?? params.id ?? "");
  return <CustomerWorkbench key={id} id={id} embedded={embedded} />;
}

function CustomerWorkbench({ id, embedded }: { id: string; embedded: boolean }) {
  const { user } = useSession();
  const { t, language, translateError, formatDate, formatDateTime } = useTranslation();
  const it = language === "it";
  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [activeTab, setActiveTab] = useState("personal");
  const [lastClinical, setLastClinical] = useState<string>("optometry");
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingClinical, setEditingClinical] = useState(false);
  const [editingCart, setEditingCart] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const leaveLock = useRef(false);
  const profileSaveRef = useRef<DraftSave | null>(null);
  const clinicalSaveRef = useRef<DraftSave | null>(null);
  const cartSaveRef = useRef<DraftSave | null>(null);
  const registerProfileSave = useCallback((save: DraftSave | null) => { profileSaveRef.current = save; }, []);
  const registerClinicalSave = useCallback((save: DraftSave | null) => { clinicalSaveRef.current = save; }, []);
  const registerCartSave = useCallback((save: DraftSave | null) => { cartSaveRef.current = save; }, []);
  const [exitTab, setExitTab] = useState<string | null>(null);
  const [identityMount, setIdentityMount] = useState<HTMLDivElement | null>(null);
  const [actionMount, setActionMount] = useState<HTMLDivElement | null>(null);
  const [savedProfile, setSavedProfile] = useState<Customer | null>(null);
  const record = useApiResource<{ data: Customer }>("/customers/" + id);
  const history = useApiResource<Page<CustomerEvent>>("/customers/" + id + "/history?page=" + historyPage);
  const fetchedProfile = record.data?.data;
  // Use the confirmed server response while the same record revalidates, so
  // opening Edit immediately cannot initialize a draft from an older version.
  const c = fetchedProfile && savedProfile?.id === fetchedProfile.id && savedProfile.version > fetchedProfile.version
    ? savedProfile : fetchedProfile;
  const can = (permission: string) => !!user?.permissions.includes(permission);
  const canEdit = c?.status === "active" && can("customers.edit");
  const canReadOptical = can("optical.read");
  // Consent placement and Sales remain intentionally gated; the design approval
  // does not authorize changing who has access or altering the underlying workflows.
  const showDeferredCustomerTabs = false;
  const editingAny = editingProfile || editingClinical || editingCart;
  const blocker = useBlocker(editingAny || leavingBusy);
  const clearEditing = () => { setEditingProfile(false); setEditingClinical(false); setEditingCart(false); };
  const choose = (next: string) => {
    if (next === activeTab || leaveLock.current) return;
    setLeaveError("");
    if (editingAny) { setExitTab(next); return; }
    if (isClinical(next) || next === "optical") setLastClinical(next);
    setActiveTab(next);
  };
  const finishExit = () => {
    clearEditing();
    if (blocker.state === "blocked") blocker.proceed?.();
    else if (exitTab) {
      if (isClinical(exitTab) || exitTab === "optical") setLastClinical(exitTab);
      setActiveTab(exitTab);
    }
    setExitTab(null);
  };
  const cancelExit = () => {
    if (blocker.state === "blocked") blocker.reset?.();
    setExitTab(null);
  };
  const abandon = () => {
    if (leaveLock.current) return;
    setLeaveError("");
    finishExit();
  };
  const stay = () => {
    if (leaveLock.current) return;
    cancelExit();
  };
  const saveAndLeave = async () => {
    if (leaveLock.current) return;
    leaveLock.current = true;
    setLeavingBusy(true);
    setLeaveError("");
    const saver = editingProfile ? profileSaveRef.current : editingClinical ? clinicalSaveRef.current : cartSaveRef.current;
    try {
      // A normal save might have finished while the guard was open. In that
      // case the draft is already persisted and must not be submitted again.
      if (!editingAny || (saver && await saver())) {
        finishExit();
        return;
      }
      cancelExit();
      setLeaveError(it ? "Salvataggio non completato. Controlla i campi e riprova." : "Changes were not saved. Review the fields and try again.");
    } catch (error) {
      cancelExit();
      setLeaveError(error instanceof Error ? translateError(error.message) : t("customers.saveFailed"));
    } finally {
      leaveLock.current = false;
      setLeavingBusy(false);
    }
  };
  const eventLabel = (action: string) => {
    const key = "customers.event." + action.replace(/\./g, "_");
    const value = t(key);
    return value === key ? action.replace(/[._]/g, " ") : value;
  };
  const fieldLabel = (field: string) => {
    const key = "customers.field." + field;
    const value = t(key);
    return value === key ? field.replace(/_/g, " ") : value;
  };
  const reloadCustomer = () => { record.reload(); history.reload(); };
  const changeStatus = async () => {
    if (!c) return;
    setBusy(true);
    setMessage("");
    try {
      await api.request("/customers/" + id + "/status", {
        method: "PATCH",
        body: JSON.stringify({ status: c.status === "active" ? "archived" : "active", version: c.version, reason }),
      });
      setStatusOpen(false);
      setReason("");
      reloadCustomer();
    } catch (error) {
      setMessage(error instanceof Error ? translateError(error.message) : t("customers.statusChangeFailed"));
    } finally {
      setBusy(false);
    }
  };

  if (!c) return (
    <div className="crm-customer-surface space-y-2">
      {!embedded && <Button asChild variant="outline"><Link to="/customers">{t("customers.back")}</Link></Button>}
      {record.error ? <><p role="alert">{translateError(record.error)}</p><Button onClick={record.reload}>{t("common.retry")}</Button></> : <CrmLoading label={t("customers.loadingCustomer")} />}
    </div>
  );

  const cellular = customerCellularE164(c, user?.shop?.country);
  const remindersWhatsAppHref = cellular ? whatsappWebUrl(cellular) : null;

  const tabs = [
    { id: "personal", label: t("customers.tabPersonal"), visible: true },
    { id: "optical", label: t("customers.tabOptical"), visible: canReadOptical },
    { id: "documents", label: t("customers.tabImagesReports"), visible: can("files.read") },
    { id: "cart", label: t("customers.tabCart"), visible: can("orders.write") },
    { id: "history", label: t("customers.tabHistory"), visible: true },
    { id: "agenda", label: t("nav.agenda"), visible: can("agenda.read") },
    { id: "payments", label: t("customers.tabPayments"), visible: can("payments.read") },
    { id: "communications", label: t("customers.tabCommunications"), visible: can("communications.read") },
    { id: "sales", label: t("customers.tabSales"), visible: showDeferredCustomerTabs && can("orders.read") },
    { id: "reminders", label: t("customers.tabReminders"), visible: can("reminders.read") },
    { id: "family-privacy", label: t("customers.tabFamilyPrivacy"), visible: showDeferredCustomerTabs },
  ].filter(({ visible }) => visible);
  const sideTabs = tabs.flatMap((tab) => tab.id === "optical"
    ? [...(["optometry", "contact_lens", "examination"] as const).map((kind) => ({ id: kind, label: t(clinicalNames[kind]) })), tab]
    : [tab]);
  const group = isClinical(activeTab) ? "optical" : activeTab;
  const activeLabel = sideTabs.find((tab) => tab.id === activeTab)?.label ?? "";
  const editingIdentity = activeTab === "personal" && editingProfile && canEdit;
  const groupCode = c.custom_fields?.["Customer group"] ?? "";
  const groupName = ["active", "ecommerce", "occasional", "inactive"].includes(groupCode) ? t("customers.group." + groupCode) : groupCode;
  const summaryLabels = [
    [[t("customers.field.title"), c.title], [t("customers.field.last_name"), c.last_name], [t("customers.field.first_name"), c.first_name], [t("customers.field.customer_group"), groupName], [t("desktop.customerCode"), c.id]],
    [[t("customers.field.street_address"), c.street_address], [t("customers.field.city"), c.city], [t("customers.field.postal_code"), c.postal_code], [t("customers.field.residence_province_code"), c.residence_province_code], [t("customers.dateOfBirth"), c.date_of_birth ? formatDate(c.date_of_birth, "UTC") : ""], [t("customers.field.age"), customerAge(c.date_of_birth)]],
  ] as const;
  const historyLink = (event: CustomerEvent) => {
    if (event.subject_type === "order" && can("orders.read")) return <Link to={"/orders/" + event.subject_id}>{t("customers.openOrder")}</Link>;
    if (event.subject_type === "laboratory_job" && can("laboratory.read")) return <Link to="/laboratory">{t("desktop.openLabJob")}</Link>;
    if (event.subject_type === "customer_import" && can("imports.read")) return <Link to={"/customer-imports/" + event.subject_id}>{t("customers.openImport")}</Link>;
    if (event.subject_type === "optical_record" && canReadOptical) return <Link to={"/customers/" + c.id + "/optical/" + event.subject_id + "/print"}>{t("customers.openCareSheet")}</Link>;
    return null;
  };

  return (
    <div className="crm-customer-surface crm-customer-detail" data-customer-workbench>
      <aside className="crm-customer-rail" aria-label={t("nav.customers")}>
        <p className="crm-customer-rail-label">{t("nav.customers")}</p>
        <nav aria-label={it ? "Sezioni cliente" : "Customer sections"} className="crm-customer-side-links">
          {sideTabs.map(({ id: section, label }) => (
            <button type="button" key={section} aria-current={activeTab === section ? "page" : undefined} onClick={() => choose(section)}>{label}</button>
          ))}
        </nav>
        <section className="crm-customer-side-panel">
          <h2 className="crm-customer-rail-label">{t("desktop.selectedCustomer")}</h2>
          <div className="crm-customer-side-info">
            <h1>{c.first_name} {c.last_name}</h1>
            <p>{t("status." + c.status)}</p>
            <p>{t("customers.customerCreated", { id: c.id, date: formatDate(c.created_at) })}</p>
          </div>
        </section>
        {!embedded && <section className="crm-customer-side-panel">
          <h2 className="crm-customer-rail-label">{it ? "Navigazione" : "Navigation"}</h2>
          <Link className="crm-customer-return" to="/customers"><ArrowLeft aria-hidden="true" size={13} />{t("customers.back")}</Link>
        </section>}
        {(can("agenda.read") || can("orders.write")) && <section className="crm-customer-side-panel">
          <h2 className="crm-customer-rail-label">{it ? "Funzioni rapide" : "Quick actions"}</h2>
          <div className="crm-customer-side-links">
            {can("agenda.read") && <button type="button" onClick={() => choose("agenda")}><CalendarDays aria-hidden="true" size={13} />{t("nav.agenda")}</button>}
            {can("orders.write") && <button type="button" onClick={() => choose("cart")}><ShoppingCart aria-hidden="true" size={13} />{t("customers.tabCart")}</button>}
          </div>
        </section>}
      </aside>

      <section className="crm-customer-main" aria-label={t("customers.profile")}>
        <header className="crm-customer-summary" data-customer-identity>
          <h1 className="crm-customer-mobile-name">{c.first_name} {c.last_name}</h1>
          {editingIdentity && <div ref={setIdentityMount} className="crm-customer-identity-form" />}
          {!editingIdentity && summaryLabels.map((row, index) => (
            <dl className={"crm-customer-identity-row crm-customer-identity-row-" + index} key={index}>
              {row.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "-"}{value === "" && "-"}</dd></div>)}
            </dl>
          ))}
        </header>
        {record.error && <p role="alert" className="crm-customer-error">{translateError(record.error)}</p>}
        {leaveError && editingAny && <p role="alert" className="crm-customer-error">{leaveError}</p>}

        <Tabs value={group} onValueChange={(next) => choose(next === "optical" ? lastClinical : next)} className="crm-customer-sections">
          <TabsList aria-label={it ? "Schede cliente" : "Customer tabs"} className="crm-customer-tabs">
            {tabs.map(({ id: section, label }) => <TabsTrigger value={section} key={section}>{label}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="personal" className="crm-customer-pane">
            <CustomerForm key={editingIdentity ? "edit" : ("read:" + c.version)} inline customer={c} readOnly={!editingIdentity} hideInlineIdentity={!editingIdentity}
              identityMount={identityMount} actionMount={actionMount} registerSaveAndLeave={registerProfileSave}
              onClose={() => setEditingProfile(false)} onSaved={(saved) => { setSavedProfile(saved); setEditingProfile(false); reloadCustomer(); }} />
          </TabsContent>
          <TabsContent value="optical" className="crm-customer-pane crm-customer-clinical-pane">
            <Tabs value={activeTab} onValueChange={choose}>
              <TabsList aria-label={it ? "Schede cliniche" : "Clinical sheets"} className="crm-customer-tabs crm-customer-clinical-tabs">
                {(["optometry", "examination", "optical", "contact_lens"] as const).map((section) => <TabsTrigger key={section} value={section}>{section === "optical" ? (it ? "Prescrizioni e occhiali" : "Prescriptions and glasses") : t(clinicalNames[section])}</TabsTrigger>)}
              </TabsList>
              {clinicalKinds.map((kind) => <TabsContent value={kind} key={kind} className="crm-customer-clinical-content">
                <OpticalClinicalSheet key={c.id + ":" + kind} customer={c} kind={kind} onChange={history.reload} actionMount={actionMount} onEditingChange={setEditingClinical} registerSaveAndLeave={registerClinicalSave} onLensDocuments={can("files.read") ? () => choose("documents") : undefined} />
              </TabsContent>)}
              <TabsContent value="optical" className="crm-customer-clinical-content"><OpticalCare customer={c} onChange={history.reload} hiddenKinds={[...clinicalKinds]} onEditingChange={setEditingClinical} registerSaveAndLeave={registerClinicalSave} /></TabsContent>
            </Tabs>
          </TabsContent>
          {["communications", "reminders", "payments"].map((module) => <TabsContent key={module} value={module} className="crm-customer-pane" data-customer-module={module}><OperationsWorkspace module={module} customerId={c.id} customerName={[c.first_name, c.last_name].filter(Boolean).join(" ")} customerWhatsAppHref={module === "reminders" ? remindersWhatsAppHref : undefined} compact /></TabsContent>)}
          <TabsContent value="cart" className="crm-customer-pane"><CustomerCart customerId={c.id} customerName={c.first_name + " " + c.last_name} onCompleted={reloadCustomer} onEditingChange={setEditingCart} registerSaveAndLeave={registerCartSave} /></TabsContent>
          <TabsContent value="documents" className="crm-customer-pane"><DocumentsPanel customerId={c.id} onChange={history.reload} /></TabsContent>
          <TabsContent value="agenda" className="crm-customer-pane" data-customer-module="agenda"><CalendarPage customer={c} onReminders={can("reminders.read") ? () => choose("reminders") : undefined} /></TabsContent>
          {showDeferredCustomerTabs && <TabsContent value="sales" className="crm-customer-pane"><CustomerSales customerId={c.id} /></TabsContent>}
          {showDeferredCustomerTabs && <TabsContent value="family-privacy" className="crm-customer-pane"><CustomerFamilyPanel customerId={c.id} canWrite={can("customers.edit")} /><CustomerPrivacyPanel customerId={c.id} canWrite={can("customers.edit")} canManageCommunications={can("communications.manage")} /></TabsContent>}
          <TabsContent value="history" className="crm-customer-pane">
            <Card>
              <CardHeader><CardTitle>{t("customers.historyTitle")}</CardTitle></CardHeader>
              <CardContent>
                {history.error && <p role="alert">{translateError(history.error)}</p>}
                {history.loading && <CrmLoading label={t("customers.loadingHistory")} />}
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>{it ? "Data e ora" : "Date and time"}</TableHead>
                    <TableHead>{it ? "Evento" : "Event"}</TableHead>
                    <TableHead>{it ? "Operatore" : "Operator"}</TableHead>
                    <TableHead>{it ? "Dettaglio" : "Details"}</TableHead>
                    <TableHead>{t("desktop.actions")}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>{history.data?.data.map((event) => <TableRow key={event.id}>
                    <TableCell>{formatDateTime(event.created_at)}</TableCell>
                    <TableCell>{eventLabel(event.action)}</TableCell>
                    <TableCell>{event.actor?.name || t("common.system")}</TableCell>
                    <TableCell>{!!event.changed_fields?.length && <p>{t("customers.fieldsChanged", { list: event.changed_fields.map(fieldLabel).join(", ") })}</p>}{event.reason && <p>{event.reason}</p>}</TableCell>
                    <TableCell className="underline">{historyLink(event)}</TableCell>
                  </TableRow>)}</TableBody>
                </Table>
                <div className="crm-customer-history-pager">
                  <Button variant="outline" disabled={historyPage <= 1 || history.loading} onClick={() => setHistoryPage((page) => page - 1)}>{t("customers.previousHistory")}</Button>
                  <span>{t("customers.historyPaging", { page: historyPage, total: history.data?.last_page || 1 })}</span>
                  <Button variant="outline" disabled={history.loading || historyPage >= (history.data?.last_page || 1)} onClick={() => setHistoryPage((page) => page + 1)}>{t("customers.nextHistory")}</Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        <p className="crm-customer-context-line">{t("nav.customers")} / {activeLabel} <span>{t("status." + c.status)}</span></p>
      </section>

      <aside className="crm-customer-actions" aria-label={t("desktop.actions")}>
        <p className="crm-customer-rail-label">{t("desktop.actions")}</p>
        <div className="crm-customer-action-list">
          {activeTab === "personal" && canEdit && !editingProfile && <Button variant="outline" onClick={() => setEditingProfile(true)}><Pencil aria-hidden="true" />{t("customers.edit")}</Button>}
          <div className="crm-customer-action-mount" ref={setActionMount} />
          {c.status === "active" && can("communications.send") && can("communications.read") && <>
            {c.email && <Button variant="outline" asChild><Link to={"/communications?" + new URLSearchParams({ customer: String(c.id), compose: "email" })}><Mail aria-hidden="true" />{t("ops.email")}</Link></Button>}
            <CustomerWhatsApp customer={c} shopCountry={user?.shop?.country} label={t("ops.whatsapp")} clickToChat={embedded} />
          </>}
          {!editingProfile && !editingClinical && can("customers.write") && can("customers.archive") && <Button variant="outline" onClick={() => { setMessage(""); setStatusOpen(true); }}>{c.status === "active" ? <Archive aria-hidden="true" /> : <ArchiveRestore aria-hidden="true" />}{c.status === "active" ? t("customers.archive") : t("customers.restore")}</Button>}
        </div>
      </aside>

      <Dialog open={statusOpen} onOpenChange={(open) => { if (!busy) setStatusOpen(open); }}>
        <DialogContent className="crm-customer-portal">
          <DialogHeader><DialogTitle>{c.status === "active" ? t("customers.archive") : t("customers.restore")}</DialogTitle><DialogDescription>{t("customers.statusDialogDescription")}</DialogDescription></DialogHeader>
          <Label htmlFor="status-reason">{t("common.reason")}</Label>
          <Textarea id="status-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} />
          {message && <p role="alert" className="text-destructive">{message}</p>}
          <Button disabled={busy || reason.trim().length < 3} onClick={() => void changeStatus()}>{t("customers.confirmStatusChange")}</Button>
        </DialogContent>
      </Dialog>
      <Dialog open={exitTab !== null || blocker.state === "blocked"} onOpenChange={(open) => { if (!open) stay(); }}>
        <DialogContent className="crm-customer-portal" aria-busy={leavingBusy} onEscapeKeyDown={event => { if (leaveLock.current) event.preventDefault(); }} onPointerDownOutside={event => { if (leaveLock.current) event.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>{it ? "Uscire senza salvare?" : "Leave without saving?"}</DialogTitle>
            <DialogDescription>{it ? "Salva le modifiche prima di uscire, oppure scartale o continua la modifica." : "Save changes before leaving, discard them, or keep editing."}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={leavingBusy} onClick={stay}>{it ? "Continua la modifica" : "Keep editing"}</Button>
            <Button variant="destructive" disabled={leavingBusy} onClick={abandon}>{it ? "Esci senza salvare" : "Discard and leave"}</Button>
            <Button disabled={leavingBusy} onClick={() => void saveAndLeave()}>{leavingBusy ? t("common.saving") : it ? "Salva ed esci" : "Save and leave"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
