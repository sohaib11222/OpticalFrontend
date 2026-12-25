import { canOpenDocuments } from "@/lib/documents-workspace-access";
import { canAccessVerifiedAccount } from "../../../contracts/session";
import { useSession } from "@/auth/session";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { warehouseEntry, warehouseWorkspace } from "@/pages/eCommerce/warehouse-navigation";
import type { LucideIcon } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import {
  BarChart3,
  LineChart,
  Box,
  CalendarDays,
  ChevronDown,
  FileSpreadsheet,
  Files,
  History,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  MessagesSquare,
  PackageSearch,
  Truck,
  PlugZap,
  Settings,
  ShoppingBag,
  UserCog,
  Users,
  WalletCards,
  Workflow,
  AlarmClock,
  FlaskConical,
} from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";

type NavItem = {
  to: string;
  label: string;
  Icon: LucideIcon;
  show: boolean;
};

type NavSection = {
  label: string;
  to?: string;
  Icon?: LucideIcon;
  show?: boolean;
  items?: NavItem[];
};

function isActive(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(to + "/");
}

const DESK_TABS = ["nav.home", "nav.customers", "nav.calendar", "nav.sales", "nav.laboratory", "nav.inventory", "nav.documents", "nav.reports", "nav.vista", "nav.shopSettings"];
const OWNED_PATHS: Record<string, string[]> = {
  "nav.customers": ["/customers", "/customer-imports"],
  "nav.administration": ["/administration", "/employees"],
  "nav.reports": ["/reports/sales"],
};

export function HorizontalNav({ children, toolbarEnd }: { children?: ReactNode; toolbarEnd?: ReactNode }) {
  const { user } = useSession();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const active = canAccessVerifiedAccount(user) && user?.shop?.status === "active";
  const can = (permission: string) => !!active && Boolean(user?.permissions.includes(permission));
  const canOpenAdministration = can("financial.accounting") && (can("accounting.read") || can("fiscal.read") || can("compliance.read"));
  const canOpenMarketing = can("communications.read");

  const sections: NavSection[] = [
    { label: "nav.home", to: "/dashboard", Icon: LayoutDashboard, show: can("reports.read") || can("operations.read") },
    {
      label: "nav.customers",
      to: "/customer-workspace",
      Icon: Users,
      show: can("customers.read"),
      items: [
        { to: "/customers", label: "nav.customerList", Icon: Users, show: can("customers.read") },
        { to: "/customer-imports", label: "nav.customerImports", Icon: FileSpreadsheet, show: can("imports.read") },
      ],
    },
    {
      label: "nav.sales",
      Icon: ShoppingBag,
      items: [
        { to: "/orders", label: "nav.orders", Icon: ShoppingBag, show: can("orders.read") },
        { to: "/payments", label: "ops.payments", Icon: WalletCards, show: can("payments.read") },
      ],
    },
    { label: "nav.laboratory", to: "/laboratory", Icon: FlaskConical, show: can("laboratory.read") },
    {
      label: "nav.inventory",
      to: warehouseEntry(user?.permissions),
      Icon: PackageSearch,
      show: can("products.read") || can("stock.read") || can("procurement.read") || can("suppliers.read"),
      items: [
        { to: "/inventory", label: "products.stockBalances", Icon: PackageSearch, show: can("stock.read") },
        { to: "/products", label: "nav.products", Icon: Box, show: can("products.read") },
        { to: "/inventory/operations", label: "inventoryOps.title", Icon: Truck, show: can("stock.read") || can("procurement.read") || can("suppliers.read") },
      ],
    },
    { label: "nav.documents", to: "/documents", Icon: Files, show: can("files.read") || ((can("procurement.read")||can("financial.accounting")) && canOpenDocuments(user?.permissions)) },
    { label: "nav.calendar", to: "/agenda", Icon: CalendarDays, show: can("agenda.read") },
    {
      label: "nav.administration",
      to: canOpenAdministration ? "/administration" : "/employees",
      Icon: WalletCards,
      show: canOpenAdministration || can("employees.read"),
      items: [
        { to: "/employees", label: "ops.employees", Icon: UserCog, show: can("employees.read") },
      ],
    },
    { label: "nav.reports", to: "/reports/sales", Icon: BarChart3, show: can("reports.read") && can("financial.turnover") },
    { label: "nav.statistics", to: "/reports/analytics", Icon: LineChart, show: can("reports.advanced") },
    {
      label: "nav.marketing",
      to: canOpenMarketing ? "/communications" : can("reminders.read") ? "/reminders" : "/followups",
      Icon: MessagesSquare,
      show: canOpenMarketing || can("reminders.read") || can("followups.read"),
      items: [
        { to: "/communications", label: "ops.communications", Icon: MessagesSquare, show: can("communications.read") },
        { to: "/reminders", label: "ops.reminders", Icon: AlarmClock, show: can("reminders.read") },
        { to: "/followups", label: "ops.followups", Icon: Workflow, show: can("followups.read") },
      ],
    },
    {
      label: "nav.archive",
      Icon: History,
      items: [
        { to: "/customer-imports", label: "nav.customerImports", Icon: FileSpreadsheet, show: can("imports.read") },
        { to: "/activity", label: "ops.audit", Icon: History, show: can("audit.read") },
        { to: "/support", label: "desktop.support", Icon: LifeBuoy, show: can("support.read") },
      ],
    },
    { label: "nav.shopSettings", to: "/shop/settings", Icon: Settings, show: can("shop.view") },
    { label: "nav.vista", to: can("integrations.read") ? "/integrations/vista" : "/integrations/vista/internal-warehouse", Icon: PlugZap, show: can("integrations.read") || can("internal_warehouse.read"), items: [{ to: "/integrations/vista/internal-warehouse", label: "nav.internalWarehouse", Icon: Box, show: can("internal_warehouse.read") || can("integrations.read") }] },
  ];

  const visible = sections
    .map((section) => ({ ...section, items: section.items?.filter((item) => item.show) }))
    .filter((section) => section.to ? section.show : section.show || section.items?.length);

  const deskTabs = DESK_TABS.flatMap(key => visible.filter(section => section.label === key));
  const ordered = [...deskTabs, ...visible.filter(section => !DESK_TABS.includes(section.label))];
  // The standalone publication editor belongs to Vista; ordinary product screens remain under Inventory.
  const isVistaPublication = /^\/products\/[^/]+\/vista\/?$/.test(pathname) && visible.some(section => section.label === "nav.vista");
  const currentWarehouse = warehouseWorkspace(pathname) ?? (!isVistaPublication && /^\/products\/[^/]+\/vista\/?$/.test(pathname) ? "products" : undefined);
  const itemIsActive = (section: NavSection, to: string) => section.label === "nav.inventory"
    ? currentWarehouse === warehouseWorkspace(to) && (to !== "/warehouse" || pathname === to)
    : isActive(pathname, to);
  const sectionIsActive = (section: NavSection) => isVistaPublication
    ? section.label === "nav.vista"
    : section.label === "nav.inventory" ? !!currentWarehouse
      : [section.to, ...(OWNED_PATHS[section.label] ?? []), ...(section.items ?? []).map(item => item.to)]
    .some(to => !!to && isActive(pathname, to));

  return (
    <nav aria-label={t("app.name")} className="crm-nav-frame shrink-0">
    <div className="crm-nav-toolbar">
      <div className="crm-nav-mobile">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-between gap-2 px-3" aria-label={t("app.name")}>
              <span className="flex items-center gap-2"><Menu className="size-4" />{t("desktop.menu")}</span>
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="crm-nav-menu max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto">
            {ordered.map((section) => {
              const items = section.items ?? [];
              const SectionIcon = section.Icon;

              if (items.length === 0 && section.to) {
                return (
                  <DropdownMenuItem key={section.label} asChild>
                    <Link to={section.to} aria-current={section.label === "nav.inventory" && itemIsActive(section, section.to) ? "page" : undefined} className={cn(itemIsActive(section, section.to) && "bg-accent text-accent-foreground")}>
                      {SectionIcon && <SectionIcon />}
                      {t(section.label)}
                    </Link>
                  </DropdownMenuItem>
                );
              }

              return (
                <Fragment key={section.label}>
                  <DropdownMenuLabel className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
                    {SectionIcon && <SectionIcon className="size-3.5" />}
                    {t(section.label)}
                  </DropdownMenuLabel>
                  {section.to && (section.label !== "nav.inventory" || !items.some(item => item.to === section.to)) && (
                    <DropdownMenuItem asChild>
                      <Link to={section.to} aria-current={section.label === "nav.inventory" && itemIsActive(section, section.to) ? "page" : undefined} className={cn(itemIsActive(section, section.to) && "bg-accent text-accent-foreground")}>
                        {SectionIcon && <SectionIcon />}
                        {t(section.label)}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {items.map(({ to, label, Icon }) => (
                    <DropdownMenuItem key={to} asChild>
                      <Link to={to} aria-current={itemIsActive(section, to) ? "page" : undefined} className={cn(itemIsActive(section, to) && "bg-accent text-accent-foreground")}>
                        <Icon />
                        {t(label)}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                </Fragment>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="crm-nav-desktop">
        <div className="crm-module-strip">
          {ordered.map((section) => {
            if (section.to && section.Icon) {
              const Icon = section.Icon;
              const sectionItems = section.items ?? [];
              const sectionActive = sectionIsActive(section);
              return (
                <div key={section.label} data-module={section.label} className="crm-module-group flex items-stretch">
                  <NavLink
                    to={section.to}
                    end={isVistaPublication}
                    className={({ isActive: activeLink }) => cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "crm-module-link",
                      (activeLink || sectionActive) && "border-primary bg-accent/60 text-foreground",
                    )}
                  >
                    <Icon aria-hidden="true" />
                    <span>{t(section.label)}</span>
                  </NavLink>
                  {sectionItems.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={t(section.label)} className={cn("crm-module-chevron", sectionActive && "border-primary bg-accent/60 text-foreground")}>
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="crm-nav-menu min-w-52">
                        {sectionItems.map(({ to, label, Icon: ItemIcon }) => (
                          <DropdownMenuItem key={to} asChild>
                            <Link to={to} aria-current={itemIsActive(section, to) ? "page" : undefined} className={cn(itemIsActive(section, to) && "bg-accent text-accent-foreground")}><ItemIcon />{t(label)}</Link>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            }

            const items = section.items ?? [];
            const activeSection = sectionIsActive(section);
            const SectionIcon = section.Icon;
            return (
              <DropdownMenu key={section.label}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "crm-module-link crm-module-menu-trigger",
                      activeSection && "border-primary bg-accent/60 text-foreground",
                    )}
                  >
                    {SectionIcon && <SectionIcon aria-hidden="true" />}
                    <span>{t(section.label)}</span>
                    <ChevronDown className="crm-module-menu-arrow" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="crm-nav-menu min-w-52">
                  {items.map(({ to, label, Icon }) => (
                    <DropdownMenuItem key={to} asChild>
                      <Link to={to} aria-current={itemIsActive(section, to) ? "page" : undefined} className={cn(itemIsActive(section, to) && "bg-accent text-accent-foreground")}>
                        <Icon />
                        {t(label)}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })}
        </div>
      </div>
      {toolbarEnd && <div className="crm-nav-search">{toolbarEnd}</div>}
      <span className="crm-nav-wordmark" aria-hidden="true">{t("app.name")}</span>
    </div>
    {deskTabs.length > 0 && <nav aria-label={t("desktop.moduleTabs")} className="crm-nav-tabs">
      {deskTabs.map(section => {
        const selected = sectionIsActive(section);
        const label = t(section.label);
        const className = cn("crm-nav-tab", selected && "crm-nav-tab-active");
        if (section.to) return <NavLink key={section.label} to={section.to} end={isVistaPublication} aria-label={t("desktop.moduleTab", { name: label })} className={className}>{label}</NavLink>;
        return <DropdownMenu key={section.label}>
          <DropdownMenuTrigger aria-label={t("desktop.moduleTab", { name: label })} className={className}>{label}<ChevronDown aria-hidden="true" /></DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="crm-nav-menu min-w-52">
            {section.items?.map(({ to, label: itemLabel, Icon }) => <DropdownMenuItem key={to} asChild>
              <Link to={to} aria-current={itemIsActive(section, to) ? "page" : undefined}><Icon />{t(itemLabel)}</Link>
            </DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>;
      })}
    </nav>}
    {children}
    </nav>
  );
}
