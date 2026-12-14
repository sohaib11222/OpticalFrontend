import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import CustomerSales from "./CustomerSales";
import CustomerCart from "./CustomerCart";
import ShadcnFullCalendar from "@/components/calendar/shadcn-full-calendar";
import DocumentsPanel from "@/pages/documents/DocumentsPanel";
import OpticalCare, { OpticalQuickRecord } from "@/pages/optical/OpticalCare";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Mail, MapPin, Phone } from "lucide-react";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Customer, CustomerEvent, Page } from "../../../../contracts/customers";
import type { OpticalDefinition } from "../../../../contracts/optical";
import { openWhatsAppWeb, whatsappWebUrl } from "../../../../contracts/operations/shared";
import CustomerForm from "./CustomerForm";
import CustomerFamilyPanel from "./CustomerFamilyPanel";
import CustomerPrivacyPanel from "./CustomerPrivacyPanel";

function openCustomerWhatsApp(phone: string, name: string) {
  openWhatsAppWeb(whatsappWebUrl(phone, `Hello ${name},`));
}

/** Reused by the standalone customer URL and the new selection workspace. */
export default function CustomerDetails({ customerId, embedded = false }: { customerId?: number; embedded?: boolean }) {
  const params = useParams();
  const id = String(customerId ?? params.id ?? "");
  const { user } = useSession();
  const { t, translateError, formatDate, formatDateTime } = useTranslation();
  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [activeTab, setActiveTab] = useState("personal");
  const [quickKind, setQuickKind] = useState<OpticalDefinition["kind"] | null>(null);
  const [opticalKind, setOpticalKind] = useState<string | undefined>();
  const record = useApiResource<{ data: Customer }>("/customers/" + id);
  const history = useApiResource<Page<CustomerEvent>>("/customers/" + id + "/history?page=" + historyPage);
  const c = record.data?.data;
  const canWrite = user?.permissions.includes("customers.write");
  const canEdit = c?.status === "active" && !!user?.permissions.includes("customers.edit");
  const canReadOptical = !!user?.permissions.includes("optical.read");
  const canWriteOptical = c?.status === "active" && !!user?.permissions.includes("optical.write");
  const sourceLabel = (value: string) => {
    const key = "customers.source." + value;
    const translated = t(key);
    return translated !== key ? translated : value;
  };
  const sexLabel = (value: string) => {
    const key = "customers.sex." + value.toLowerCase();
    const translated = t(key);
    return translated !== key ? translated : value;
  };
  const eventLabel = (action: string) => {
    const key = "customers.event." + action;
    const translated = t(key);
    return translated !== key ? translated : action.replace(/\./g, " ").replace(/_/g, " ");
  };
  const fieldLabel = (field: string) => {
    const key = "customers.field." + field;
    const translated = t(key);
    return translated !== key ? translated : field.replace(/_/g, " ");
  };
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
      record.reload();
      history.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("customers.statusChangeFailed"));
    } finally {
      setBusy(false);
    }
  };

  if (!c) return (
    <div className="space-y-4">
      {!embedded && <Button asChild variant="outline"><Link to="/customers">{t("customers.back")}</Link></Button>}
      {record.error ? <><p role="alert">{record.error}</p><Button onClick={record.reload}>{t("common.retry")}</Button></> : <p role="status">{t("customers.loadingCustomer")}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {!embedded && <Button variant="outline" size="icon" asChild><Link to="/customers" aria-label={t("customers.back")}><ArrowLeft /></Link></Button>}
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold">{c.first_name} {c.last_name}</h1>
            <p className="text-sm text-muted-foreground">{t("customers.customerCreated", { id: c.id, date: formatDate(c.created_at) })}</p>
          </div>
          <Badge variant="secondary">{t("status." + c.status)}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.status === "active" && user?.permissions.includes("communications.send") && user.permissions.includes("communications.read") && <>
            {c.email && <Button variant="outline" asChild><Link to={'/communications?' + new URLSearchParams({ customer: String(c.id), compose: "email" })}>{t("ops.email")}</Link></Button>}
            {c.phone && <Button variant="outline" onClick={() => openCustomerWhatsApp(c.phone!, `${c.first_name} ${c.last_name}`)}>{t("ops.whatsapp")}</Button>}
          </>}
          {canWrite && user?.permissions.includes("customers.archive") && <Button variant="outline" onClick={() => { setMessage(""); setStatusOpen(true); }}>{c.status === "active" ? t("customers.archive") : t("customers.restore")}</Button>}
        </div>
      </div>
      {record.error && <p role="alert">{record.error}</p>}

      <Tabs value={activeTab} onValueChange={(tab) => { setActiveTab(tab); if (tab === "optical") setOpticalKind(undefined); }} className="space-y-4">
        <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border bg-muted/30 p-1.5">
          <TabsTrigger value="personal" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabPersonal")}</TabsTrigger>
          {canReadOptical && <>
            <Button type="button" variant={quickKind === "optometry" ? "default" : "outline"} size="sm" className="shrink-0 font-semibold" disabled={!canWriteOptical} onClick={() => setQuickKind("optometry")}>{t("customers.tabOptometry")}</Button>
            <Button type="button" variant={quickKind === "contact_lens" ? "default" : "outline"} size="sm" className="shrink-0 font-semibold" disabled={!canWriteOptical} onClick={() => setQuickKind("contact_lens")}>{t("customers.tabContactLenses")}</Button>
            <Button type="button" variant={quickKind === "examination" ? "default" : "outline"} size="sm" className="shrink-0 font-semibold" disabled={!canWriteOptical} onClick={() => setQuickKind("examination")}>{t("customers.tabVisualAnalysis")}</Button>
            <TabsTrigger value="optical" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabOptical")}</TabsTrigger>
          </>}
          {user?.permissions.includes("files.read") && <TabsTrigger value="documents" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabImagesReports")}</TabsTrigger>}
          {canReadOptical && <Button type="button" variant={activeTab === "optical" && opticalKind === "glasses" ? "default" : "outline"} size="sm" className="shrink-0 font-semibold" onClick={() => { setOpticalKind("glasses"); setActiveTab("optical"); }}>{t("customers.tabGlasses")}</Button>}
          {user?.permissions.includes("orders.write") && <TabsTrigger value="cart" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabCart")}</TabsTrigger>}
          <TabsTrigger value="history" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabHistory")}</TabsTrigger>
          {user?.permissions.includes("agenda.read") && <TabsTrigger value="agenda" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("nav.agenda")}</TabsTrigger>}
          {user?.permissions.includes("payments.read") && <TabsTrigger value="payments" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabPayments")}</TabsTrigger>}
          {user?.permissions.includes("communications.read") && <TabsTrigger value="communications" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabCommunications")}</TabsTrigger>}
          {user?.permissions.includes("orders.read") && <TabsTrigger value="sales" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabSales")}</TabsTrigger>}
          {user?.permissions.includes("reminders.read") && <TabsTrigger value="reminders" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabReminders")}</TabsTrigger>}
          <TabsTrigger value="family-privacy" className="shrink-0 border border-transparent px-3 py-2 font-semibold transition-colors hover:bg-accent data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md">{t("customers.tabFamilyPrivacy")}</TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="mt-0">
          {canEdit ? (
            <CustomerForm inline customer={c} onClose={() => undefined} onSaved={() => { record.reload(); history.reload(); }} />
          ) : (
            <Card>
              <CardHeader><CardTitle>{t("customers.profile")}</CardTitle></CardHeader>
              <CardContent className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
                <p className="flex gap-2 break-all"><Mail className="h-4 w-4 shrink-0" />{c.email || t("customers.emailMissing")}</p>
                <p className="flex gap-2"><Phone className="h-4 w-4 shrink-0" />{c.phone || t("customers.phoneMissing")}</p>
                <p className="flex gap-2 sm:col-span-2"><MapPin className="h-4 w-4 shrink-0" />{[c.street_address, c.city, c.postal_code].filter(Boolean).join(", ") || t("customers.addressMissing")}</p>
                <p><span className="text-muted-foreground">{t("customers.field.fiscal_code")}: </span>{c.fiscal_code || t("common.notSupplied")}</p>
                <p><span className="text-muted-foreground">{t("customers.dateOfBirth")}: </span>{c.date_of_birth || t("common.notSupplied")}</p>
                <p><span className="text-muted-foreground">{t("customers.sex")}: </span>{c.sex ? sexLabel(c.sex) : t("common.notSupplied")}</p>
                <p><span className="text-muted-foreground">{t("customers.source")}: </span>{sourceLabel(c.source)}</p>
                {Object.entries(c.custom_fields ?? {}).map(([key, value]) => <p key={key}><span className="text-muted-foreground">{key}: </span>{value}</p>)}
              </CardContent>
            </Card>
          )}
        </TabsContent>
        {["communications", "reminders", "payments"].map((module) => <TabsContent key={module} value={module} className="mt-0"><OperationsWorkspace module={module} customerId={c.id} compact /></TabsContent>)}
        <TabsContent value="cart" className="mt-0"><CustomerCart customerId={c.id} customerName={`${c.first_name} ${c.last_name}`} onCompleted={() => { record.reload(); history.reload(); }} /></TabsContent>
        <TabsContent value="sales" className="mt-0"><CustomerSales customerId={c.id} /></TabsContent>
        <TabsContent value="documents" className="mt-0"><DocumentsPanel customerId={c.id} onChange={history.reload} /></TabsContent>
        <TabsContent value="optical" className="mt-0"><OpticalCare key={opticalKind ?? "all"} customer={c} onChange={history.reload} hiddenKinds={["optometry", "examination", "contact_lens"]} initialKind={opticalKind} /></TabsContent>
        <TabsContent value="family-privacy" className="mt-0 space-y-4"><CustomerFamilyPanel customerId={c.id} canWrite={!!user?.permissions.includes("customers.edit")} /><CustomerPrivacyPanel customerId={c.id} canWrite={!!user?.permissions.includes("customers.edit")} canManageCommunications={!!user?.permissions.includes("communications.manage")} /></TabsContent>
        <TabsContent value="agenda" className="mt-0"><Card><CardContent className="pt-6"><ShadcnFullCalendar customerId={c.id} /></CardContent></Card></TabsContent>
        <TabsContent value="history" className="mt-0">
          <Card>
            <CardHeader><CardTitle>{t("customers.historyTitle")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {history.error && <p role="alert">{translateError(history.error)}</p>}
              {history.loading && <p role="status">{t("customers.loadingHistory")}</p>}
              <ol className="space-y-4">
                {history.data?.data.map((event) => <li key={event.id} className="border-l-2 pl-4">
                  <p className="font-medium">{eventLabel(event.action)}</p>
                  <p className="text-sm text-muted-foreground">{formatDateTime(event.created_at)} · {event.actor?.name || t("common.system")}</p>
                  {!!event.changed_fields?.length && <p className="text-sm">{t("customers.fieldsChanged", { list: event.changed_fields.map(fieldLabel).join(", ") })}</p>}
                  {event.reason && <p>{event.reason}</p>}
                  {event.subject_type === "order" && user?.permissions.includes("orders.read") && <Link className="text-sm underline" to={"/orders/" + event.subject_id}>{t("customers.openOrder")}</Link>}
                  {event.subject_type === "laboratory_job" && user?.permissions.includes("laboratory.read") && <Link className="text-sm underline" to="/laboratory">Open laboratory job</Link>}
                  {event.subject_type === "customer_import" && user?.permissions.includes("imports.read") && <Link className="text-sm underline" to={"/customer-imports/" + event.subject_id}>{t("customers.openImport")}</Link>}
                  {event.subject_type === "optical_record" && user?.permissions.includes("optical.read") && <Link className="text-sm underline" to={"/customers/" + c.id + "/optical/" + event.subject_id + "/print"}>{t("customers.openCareSheet")}</Link>}
                </li>)}
              </ol>
              <div className="flex items-center gap-3">
                <Button variant="outline" disabled={historyPage <= 1 || history.loading} onClick={() => setHistoryPage((page) => page - 1)}>{t("customers.previousHistory")}</Button>
                <span>{t("customers.historyPaging", { page: historyPage, total: history.data?.last_page || 1 })}</span>
                <Button variant="outline" disabled={history.loading || historyPage >= (history.data?.last_page || 1)} onClick={() => setHistoryPage((page) => page + 1)}>{t("customers.nextHistory")}</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {quickKind && <OpticalQuickRecord customer={c} kind={quickKind} onClose={() => setQuickKind(null)} onSaved={() => { setQuickKind(null); record.reload(); history.reload(); }} />}

      <Dialog open={statusOpen} onOpenChange={(open) => { if (!busy) setStatusOpen(open); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{c.status === "active" ? t("customers.archive") : t("customers.restore")}</DialogTitle><DialogDescription>{t("customers.statusDialogDescription")}</DialogDescription></DialogHeader>
          <Label htmlFor="status-reason">{t("common.reason")}</Label>
          <Textarea id="status-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} />
          {message && <p role="alert" className="text-destructive">{message}</p>}
          <Button disabled={busy || reason.trim().length < 3} onClick={() => void changeStatus()}>{t("customers.confirmStatusChange")}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
