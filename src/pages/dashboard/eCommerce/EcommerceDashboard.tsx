import { CrmLoading, CrmLoadingValue } from "@/components/ui/crm-loading";
import { HomeOverview } from "./HomeOverview";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ShoppingBag, Users, PackageSearch, CalendarDays } from "lucide-react";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import ReportPeriod from "@/pages/reports/report-period";
import SalesAnalysisCard from "./SalesAnalysisCard";
import { wallTime } from "../../../../../contracts/timezone";
import {
  amount,
  type SalesSummary,
  type StockBalance,
  type Order,
} from "../../../../../contracts/commerce";
type Dashboard = {
  period: { from: string; to: string; timezone: string };
  currency: string | null;
  price_decimals: number;
  summary: SalesSummary[];
  trend_available: boolean;
  daily: {
    date: string;
    sales_minor: number;
    reversals_minor: number;
    net_minor: number;
  }[];
  counts: Record<string, number>;
  low_stock: StockBalance[];
  recent_orders: Order[];
};
export default function EcommerceDashboard() {
  const { user } = useSession();
  if (user?.permissions.includes("reports.read")) return <ShopDashboard />;
  return <HomeOverview>{user?.permissions.includes("operations.read") && <OperationsWorkspace module="daily" compact />}</HomeOverview>;
}
function ShopDashboard() {
  const { user } = useSession();
  const { t } = useTranslation();
  const zone = user?.shop?.timezone ?? "UTC";
  const today = wallTime(new Date().toISOString(), zone).slice(0, 10);
  const [period, setPeriod] = useState({
    from: today.slice(0, 8) + "01",
    to: today,
  });
  const query = new URLSearchParams(period);
  const r = useApiResource<Dashboard>("/dashboard?" + query);
  const d = r.data;
  const can = (permission: string) => !!user?.permissions.includes(permission);
  const canTurnover = can("financial.turnover");
  const canOrders = can("orders.read");
  const canStock = can("stock.read");
  const cards = [
    [
      "dashboard.card.confirmedOrders",
      "confirmed_orders",
      "/orders?status=confirmed",
      "orders.read",
      ShoppingBag,
      "text-[var(--crm-accent)]",
    ],
    [
      "dashboard.card.activeCustomers",
      "active_customers",
      "/customers",
      "customers.read",
      Users,
      "text-[var(--crm-accent)]",
    ],
    [
      "dashboard.card.lowStockProducts",
      "low_stock_products",
      "/inventory?low=1",
      "stock.read",
      PackageSearch,
      "text-[var(--crm-accent)]",
    ],
    [
      "dashboard.card.todayAppointments",
      "today_appointments",
      "/agenda",
      "agenda.read",
      CalendarDays,
      "text-[var(--crm-accent)]",
    ],
  ] as const;
  return (
    <HomeOverview period={period} setPeriod={setPeriod} refreshReports={r.reload} reportsBusy={r.loading}>
    <div className="ecommerce-dashboard space-y-3">
      <div className="flex flex-wrap justify-between gap-4">
        <div>
          <h2 className="crm-home-band">{t("dashboard.title")}</h2>
          <p className="text-muted-foreground">
            {user?.shop?.name} · {t("dashboard.dailyOperations")}
          </p>
        </div>
        <div className="flex gap-2">
          {canTurnover && <Button asChild variant="outline">
            <Link to={"/reports/sales?" + query}>{t("nav.salesReport")}</Link>
          </Button>}
          <Button onClick={r.reload} variant="outline" disabled={r.loading}>
            {t("dashboard.refresh")}
          </Button>
        </div>
      </div>
      <Card>
        <CardContent className="p-5">
          <ReportPeriod key={query.toString()} value={period} zone={zone} onChange={setPeriod} />
        </CardContent>
      </Card>
      {r.error && (
        <p role="alert" className="text-destructive">
          {r.error}
        </p>
      )}
      <div className="crm-loading-slot">{r.loading && <CrmLoading label={t(r.data ? "common.refreshing" : "dashboard.loading")} />}</div>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {cards.filter(([, , , permission]) => can(permission)).map(([labelKey, key, to, , Icon, gradient]) => (
          <Card key={key}>
            <CardContent className="flex justify-between items-center p-6">
              <div>
                <p className="text-muted-foreground">{t(labelKey)}</p>
                <p className="text-2xl font-semibold">
                  {r.loading && !d ? <CrmLoadingValue /> : d?.counts[key] ?? t("common.dash")}
                </p>
                <Link className="text-sm underline" to={to}>
                  {t("common.viewDetails")}
                </Link>
              </div>
              <div className={"p-1 " + gradient}>
                <Icon />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {canTurnover && <div className="grid gap-6 md:grid-cols-3">
        {(d?.summary.length
          ? d.summary
          : [
              {
                currency: d?.currency ?? t("dashboard.currencyNotSet"),
                price_decimals: d?.price_decimals ?? 2,
                sales_minor: 0,
                reversals_minor: 0,
                net_minor: 0,
              },
            ]
        ).flatMap((s) =>
          (
            [
              ["dashboard.recordedSales", s.sales_minor],
              ["dashboard.saleReversals", s.reversals_minor],
              ["dashboard.netSales", s.net_minor],
            ] as const
          ).map(([labelKey, value]) => (
            <Card key={s.currency + labelKey}>
              <CardContent className="p-6">
                <p className="text-muted-foreground">{t(labelKey)}</p>
                <p className="text-2xl font-semibold">
                  {amount(Number(value), s.currency, s.price_decimals)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("dashboard.selectedPostingDates")}
                </p>
              </CardContent>
            </Card>
          )),
        )}
      </div>}
      {can("operations.read") && <OperationsWorkspace module="daily" compact />}
      {canTurnover && d && (
        <SalesAnalysisCard
          daily={d.daily}
          currency={d.currency ?? t("dashboard.shopCurrency")}
          decimals={d.price_decimals}
          available={d.trend_available}
        />
      )}
      <div className="grid grid-cols-12 gap-6">
        {canOrders && <Card className={canStock ? "col-span-12 xl:col-span-8" : "col-span-12"}>
          <CardHeader>
            <CardTitle>{t("dashboard.recentOrders")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("nav.orders")}</TableHead>
                  <TableHead>{t("nav.customers")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("common.total")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d?.recent_orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <Link className="underline" to={"/orders/" + o.id}>
                        {o.number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {o.customer.first_name} {o.customer.last_name}
                    </TableCell>
                    <TableCell>{t("status." + o.status)}</TableCell>
                    <TableCell>
                      {amount(o.total_minor, o.currency, o.price_decimals)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {d && !d.recent_orders.length && <p>{t("dashboard.noOrders")}</p>}
          </CardContent>
        </Card>}
        {canStock && <Card className={canOrders ? "col-span-12 xl:col-span-4" : "col-span-12"}>
          <CardHeader>
            <CardTitle>{t("dashboard.lowStock")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {d?.low_stock.map((b) => (
              <div key={b.id} className="border-b pb-3">
                {can("products.read") ? <Link
                  className="font-medium underline"
                  to={"/products/" + b.product_id}
                >
                  {b.product?.name}
                </Link> : <strong>{b.product?.name}</strong>}
                <p className="text-sm">
                  {t("dashboard.availableThreshold", {
                    available: b.available,
                    threshold: b.product?.low_stock_threshold ?? 0,
                  })}
                </p>
              </div>
            ))}
            {d && !d.low_stock.length && (
              <p>{t("dashboard.noLowStock")}</p>
            )}
            <Button asChild variant="outline">
              <Link to="/inventory?low=1">{t("dashboard.viewAllLowStock")}</Link>
            </Button>
          </CardContent>
        </Card>}
      </div>
      {d && (
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.operationalSummary")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {can("customers.read") && <p>
              {t("dashboard.newCustomers", {
                count: d.counts.new_customers ?? 0,
              })}
            </p>}
            {canOrders && <p>
              {t("dashboard.newOrders", {
                count: d.counts.period_orders ?? 0,
              })}
            </p>}
            {can("agenda.read") && <p>
              {t("dashboard.visitsInPeriod", {
                count: d.counts.period_appointments ?? 0,
              })}
            </p>}
            {can("products.read") && <p>
              {t("dashboard.activeProducts", {
                count: d.counts.active_products ?? 0,
              })}
            </p>}
            {canStock && <><p>
              {t("dashboard.unitsOnHand", {
                count: d.counts.on_hand_units ?? 0,
              })}
            </p>
            <p>
              {t("dashboard.unitsReserved", {
                count: d.counts.reserved_units ?? 0,
              })}
            </p></>}
          </CardContent>
        </Card>
      )}
      {canTurnover && <p className="text-sm text-muted-foreground">
        {t("dashboard.footnote")}
      </p>}
    </div>
    </HomeOverview>
  );
}
