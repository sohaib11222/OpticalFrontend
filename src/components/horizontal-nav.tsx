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
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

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

export function HorizontalNav({ children }: { children?: ReactNode }) {
  const { user } = useSession();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = canAccessVerifiedAccount(user) && user?.shop?.status === "active";
  const can = (permission: string) => !!active && Boolean(user?.permissions.includes(permission));
  const canOpenAdministration = can("accounting.read") || can("fiscal.read") || can("compliance.read");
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
      to: "/products",
      Icon: PackageSearch,
      show: can("products.read") || can("stock.read"),
      items: [
        { to: "/products", label: "nav.products", Icon: Box, show: can("products.read") },
        { to: "/inventory/operations", label: "inventoryOps.title", Icon: Truck, show: can("stock.read") || can("procurement.read") || can("suppliers.read") },
      ],
    },
    { label: "nav.documents", to: "/documents", Icon: Files, show: can("files.read") },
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
    { label: "nav.reports", to: "/reports/sales", Icon: BarChart3, show: can("reports.read") },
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
    { label: "nav.vista", to: "/integrations/vista", Icon: PlugZap, show: can("integrations.read") },
  ];

  const visible = sections
    .map((section) => ({ ...section, items: section.items?.filter((item) => item.show) }))
    .filter((section) => section.to ? section.show : section.show || section.items?.length);

  return (
    <nav aria-label={t("app.name")} className="crm-main-nav shrink-0 border-t">
      <div className="px-3 py-1 xl:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-between gap-2 px-3" aria-label={t("app.name")}>
              <span className="flex items-center gap-2"><Menu className="size-4" />{t("desktop.menu")}</span>
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[min(22rem,calc(100vw-1.5rem))]">
            {visible.map((section) => {
              const items = section.items ?? [];
              const SectionIcon = section.Icon;

              if (items.length === 0 && section.to) {
                return (
                  <DropdownMenuItem key={section.label} asChild>
                    <Link to={section.to} className={cn(isActive(pathname, section.to) && "bg-accent text-accent-foreground")}>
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
                  {section.to && (
                    <DropdownMenuItem asChild>
                      <Link to={section.to} className={cn(isActive(pathname, section.to) && "bg-accent text-accent-foreground")}>
                        {SectionIcon && <SectionIcon />}
                        {t(section.label)}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {items.map(({ to, label, Icon }) => (
                    <DropdownMenuItem key={to} asChild>
                      <Link to={to} className={cn(isActive(pathname, to) && "bg-accent text-accent-foreground")}>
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

      <div className="hidden px-3 sm:px-6 xl:block">
        <div className="crm-module-strip flex min-h-12 flex-wrap items-stretch gap-0 py-1">
          {visible.map((section) => {
            if (section.to && section.Icon) {
              const Icon = section.Icon;
              const sectionItems = section.items ?? [];
              const sectionActive = isActive(pathname, section.to) || sectionItems.some((item) => isActive(pathname, item.to));
              return (
                <div key={section.label} className="crm-module-group flex items-stretch">
                  <NavLink
                    to={section.to}
                    className={({ isActive: activeLink }) => cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "crm-module-link gap-2 rounded-none border-b-2 border-transparent px-3",
                      (activeLink || sectionActive) && "border-primary bg-accent/60 text-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                    {t(section.label)}
                  </NavLink>
                  {sectionItems.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={t(section.label)} onClick={section.label === "nav.customers" ? undefined : () => navigate(section.to!)} className={cn("crm-module-chevron rounded-none border-b-2 border-transparent px-1.5", sectionActive && "border-primary bg-accent/60 text-foreground")}>
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-52">
                        {sectionItems.map(({ to, label, Icon: ItemIcon }) => (
                          <DropdownMenuItem key={to} asChild>
                            <Link to={to} className={cn(isActive(pathname, to) && "bg-accent text-accent-foreground")}><ItemIcon />{t(label)}</Link>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            }

            const items = section.items ?? [];
            const activeSection = items.some((item) => isActive(pathname, item.to));
            const SectionIcon = section.Icon;
            return (
              <DropdownMenu key={section.label}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "crm-module-link gap-2 rounded-none border-b-2 border-transparent px-3",
                      activeSection && "border-primary bg-accent/60 text-foreground",
                    )}
                  >
                    {SectionIcon && <SectionIcon className="size-4" />}
                    {t(section.label)}
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-52">
                  {items.map(({ to, label, Icon }) => (
                    <DropdownMenuItem key={to} asChild>
                      <Link to={to} className={cn(isActive(pathname, to) && "bg-accent text-accent-foreground")}>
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
      {children}
    </nav>
  );
}
