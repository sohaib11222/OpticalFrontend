import { SessionImage } from "@/components/SessionMedia";
import ProductVariations from "../../../../contracts/operations/ProductVariations";
import type { Product } from "../../../../contracts/commerce";
import LanguageToggle from "@/components/LanguageToggle";
import Output from "../../../../contracts/operations/Output";
import { CsvDateRangeDialog } from "@/components/crm-csv-export";
import { useId, useMemo } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MountedDialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableHead,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Context, type UI } from "../../../../contracts/operations/shared";
import Employees, {
  ActivityLog,
} from "../../../../contracts/operations/Employees";
import Reminders, {
  Followups,
} from "../../../../contracts/operations/Reminders";
import Communications from "../../../../contracts/operations/Communications";
import CommunicationsHistory from "./CommunicationsHistory";
import { CustomerReminderLayout, HomeReminderLayout, HomeFollowupLayout } from "./HomeReminders";
import { EmployeeHomeHistory, ActivityHomeHistory } from "./HomeWorkforce";
import Payments from "../../../../contracts/operations/Payments";
import { salesPaymentUI } from "./SalesPaymentsFrame";
import Daily from "../../../../contracts/operations/Daily";

const ui: UI = {
  CsvExport: CsvDateRangeDialog,
  Panel: ({ title, children, actions }) => (
    <Card>
      {(title || actions) && (
        <CardHeader>
          <div className="flex flex-wrap justify-between items-center gap-3">
            <CardTitle>{title}</CardTitle>
            {actions}
          </div>
        </CardHeader>
      )}
      <CardContent className="pt-4">{children}</CardContent>
    </Card>
  ),
  Stack: ({ children, inline }) => (
    <div className={inline ? "flex flex-wrap items-end gap-3" : "space-y-4"}>
      {children}
    </div>
  ),
  Button: ({ children, secondary, ...props }) => (
    <Button
      variant={secondary ? "outline" : "default"}
      type="button"
      {...props}
    >
      {children}
    </Button>
  ),
  Field: function Field({
    label,
    value,
    onChange,
    type = "text",
    options,
    required,
    disabled,
    min,
    max,
    hint,
  }) {
    const id = useId();
    return (
      <div className="space-y-2 min-w-40 flex-1">
        <Label htmlFor={id}>{label}</Label>
        {type === "select" ? (
          <select
            id={id}
            className="border border-input rounded-md bg-background w-full p-2 text-sm"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={required}
            disabled={disabled}
          >
            {options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : type === "textarea" ? (
          <Textarea
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={required}
            disabled={disabled}
            rows={4}
          />
        ) : (
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            type={type}
            required={required}
            disabled={disabled}
            min={min}
            max={type === "number" ? max : undefined}
            maxLength={type === "text" ? max : undefined}
          />
        )}
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
    );
  },
  Table: function Records({ headers, rows }) {
    const { t } = useTranslation();
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {headers.map((h, i) => (
                <TableHead key={i}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.map((row, n) => (
                <TableRow key={n}>
                  {row.map((cell, i) => (
                    <TableCell key={i}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={headers.length}>
                  {t("ops.noRecords")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    );
  },
  Dialog: ({ title, children, onClose }) => (
    <MountedDialog onDismiss={onClose}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <LanguageToggle />
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </MountedDialog>
  ),
  Alert: ({ children, error }) => (
    <div
      role={error ? "alert" : "status"}
      className={
        error
          ? "rounded-md border border-destructive bg-destructive/10 p-3 text-destructive text-sm"
          : "rounded-md border bg-muted/40 p-3 text-sm"
      }
    >
      {children}
    </div>
  ),
  Link: ({ to, children }) => (
    <Link to={to} className="text-primary underline underline-offset-2">
      {children}
    </Link>
  ),
};
const paymentsUi = salesPaymentUI(ui);
const customerPaymentsUi = salesPaymentUI(ui, true);
const permissions: Record<string, string> = {
  employees: "employees.read",
  activity: "audit.read",
  reminders: "reminders.read",
  followups: "followups.read",
  communications: "communications.read",
  payments: "payments.read",
  daily: "operations.read",
  variations: "products.read",
};
export default function OperationsWorkspace({
  module = "daily",
  customerId,
  customerName,
  customerWhatsAppHref,
  compact = false,
  product,
}: {
  module?: string;
  customerId?: number;
  customerName?: string;
  customerWhatsAppHref?: string | null;
  compact?: boolean;
  product?: Product;
}) {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const [params] = useSearchParams();
  const location = useLocation();
  const desktopRoute = location.pathname.replace(/\/$/, "");
  const desktopPayments = module === "payments" && (customerId != null || desktopRoute === "/payments");
  const fixedCustomerLabel = customerId == null ? undefined : customerName || t("customers.pickerNumber", { value: customerId });
  const workspaceParams = useMemo(() => {
    if (customerId == null) return params;
    const scoped = new URLSearchParams(params);
    // An unrelated balance/order deep link or recipient batch cannot change the selected record context.
    for (const name of ["id", "order", "customers"]) scoped.delete(name);
    scoped.set("customer", String(customerId));
    return scoped;
  }, [params, customerId]);
  const recipientState = location.state as { recipientIds?: number[]; recipientCount?: number } | null;
  const value = useMemo(
    () => ({
      ui: desktopPayments ? customerId == null ? paymentsUi : customerPaymentsUi : ui,
      request: api.request,
      can: (p: string) => !!user?.permissions.includes(p),
      t,
      params: workspaceParams,
      actorId: user?.id ?? 0,
      timezone: user?.shop?.timezone ?? "UTC",
      invitationUrl: (token: string) => {
        // Respect the Vite base in development/subpath deployments while
        // avoiding the retired /pulse-ui fragment URL used by the old host.
        const base = new URL(import.meta.env.BASE_URL, window.location.origin);
        const url = new URL("auth/invitation", base);
        url.searchParams.set("token", token);
        return url.toString();
      },
      initialRecipientIds: !customerId && Array.isArray(recipientState?.recipientIds) ? recipientState.recipientIds.filter((id): id is number => Number.isInteger(id) && id > 0) : [],
      initialRecipientCount: !customerId && Number.isInteger(recipientState?.recipientCount) ? Math.max(0, recipientState?.recipientCount ?? 0) : 0,
    }),
    [user, t, workspaceParams, recipientState, desktopPayments, customerId],
  );
  if (
    !module.startsWith("output-") &&
    !user?.permissions.includes(permissions[module])
  )
    return null;
  return (
    <Context.Provider value={value}>
      {module === "variations" && product ? <ProductVariations Image={SessionImage} product={product} /> : module.startsWith("output-") ? (
        <Output module={module.slice(7)} customerId={customerId} compact={compact} />
      ) : module === "employees" ? (
        <Employees HistoryLayout={desktopRoute === "/employees" ? EmployeeHomeHistory : undefined} />
      ) : module === "activity" ? (
        <ActivityLog HistoryLayout={desktopRoute === "/activity" ? ActivityHomeHistory : undefined} />
      ) : module === "reminders" ? (
        <Reminders customerId={customerId} fixedCustomerLabel={fixedCustomerLabel} customerWhatsAppHref={customerWhatsAppHref} HistoryLayout={customerId ? CustomerReminderLayout : desktopRoute === "/reminders" ? HomeReminderLayout : undefined} />
      ) : module === "followups" ? (
        <Followups HistoryLayout={desktopRoute === "/followups" ? HomeFollowupLayout : undefined} />
      ) : module === "communications" ? (
        <Communications customerId={customerId} HistoryLayout={customerId || desktopRoute === "/communications" ? CommunicationsHistory : undefined} />
      ) : module === "payments" ? (
        <Payments customerId={customerId} fixedCustomerLabel={fixedCustomerLabel} compact={compact} desktop={desktopPayments ? language === "it" ? {
          balances: "Saldi clienti", movements: "Movimenti", scope: "Ambito", payment: "Pagamento", reversal: "Storno",
          listScope: "Crediti del negozio. La ricerca filtra per riferimento; il CSV segue le date.",
          customerScope: "Elenco e CSV limitati al cliente selezionato.",
          orderScope: "Elenco limitato all’ordine selezionato. Apri il saldo per esportare solo quel record.",
        } : {
          balances: "Customer balances", movements: "Movements", scope: "Scope", payment: "Payment", reversal: "Reversal",
          listScope: "Shop receivables. Search filters by reference; CSV follows the date range.",
          customerScope: "The list and CSV are limited to the selected customer.",
          orderScope: "The list is limited to this order. Open the balance to export just that record.",
        } : undefined} />
      ) : (
        <Daily compact={compact} />
      )}
    </Context.Provider>
  );
}
