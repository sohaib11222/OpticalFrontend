import { canAccessVerifiedAccount } from "../../../contracts/session";
import { useSession } from "@/auth/session";
import { NotificationDropdown } from "@/components/notification-dropdown";
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useMatches } from "react-router-dom";
import { Glasses } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageToggle } from "@/components/LanguageToggle";
import { UserDropdown } from "@/components/UserDropdown";
import ThemeCustomizer from "@/components/theme-customizer";
import Footer from "@/layouts/Footer";
import { useTranslation } from "@/i18n";
import { CustomerQuickSearch } from "@/components/customer-quick-search";
import { CustomerSelectionBand } from "@/components/customer-selection-band";
import "./desktop-crm.css";
import { HorizontalNav } from "@/components/horizontal-nav";
import { safeRecoveryBack, type ShopRecoveryContext } from "@/lib/shop-route-recovery";
export default function AppLayout() {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const { pathname } = useLocation();
  const isNotFound = useMatches().some(match => match.id === "shop-not-found");
  const actorScope = JSON.stringify([user?.id, user?.shop?.id, user?.operator_context]);
  const activeShop = canAccessVerifiedAccount(user) && user?.shop?.status === "active";
  const visitedLanding = safeRecoveryBack(pathname, activeShop ? user?.permissions : []);
  const [lastVisit, setLastVisit] = useState<{ scope: string; path: string | null }>();
  useEffect(() => {
    if (isNotFound) return;
    setLastVisit(visit => visit?.scope === actorScope && visit.path === visitedLanding
      ? visit : { scope: actorScope, path: visitedLanding });
  }, [actorScope, isNotFound, visitedLanding]);
  const recoveryContext: ShopRecoveryContext = {
    lastRecoveryPath: lastVisit?.scope === actorScope ? lastVisit.path : null,
  };
  const isCustomerWorkspace = pathname.replace(/\/$/, "") === "/customer-workspace";
  const isCustomerModule = /^\/(?:customer-workspace|customers|customer-imports)(?:\/|$)/.test(pathname);
  const canSearchCustomers = canAccessVerifiedAccount(user) && user.shop?.status === "active" && user.permissions.includes("customers.read");
  const [subscriptionBlocked, setSubscriptionBlocked] = useState<{
    renewalUrl: string | null;
    messageKey: "vista.subscriptionInactive" | "vista.subscriptionAccessLost";
  } | null>(() => {
    const renewalUrl = user?.vista_subscription?.renewal_url;
    return user?.vista_subscription && !user.vista_subscription.active
      ? {
          renewalUrl: typeof renewalUrl === "string" && /^https:\/\//.test(renewalUrl) ? renewalUrl : null,
          messageKey: "vista.subscriptionInactive",
        }
      : null;
  });
  const headerRef = useRef<HTMLElement>(null);

  // Customer workspace tabs need the true header height rather than a fixed
  // pixel guess: the horizontal navigation can grow on narrower screens or
  // when translated labels wrap. Expose it as a CSS variable for sticky
  // workspace controls without changing document scroll behaviour.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateHeight = () => document.documentElement.style.setProperty("--app-header-height", `${header.getBoundingClientRect().height}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--app-header-height");
    };
  }, []);

  // A paid Vista connection is re-checked by the backend for every protected
  // workspace API.  Turn an expiry/suspension response into a clear, blocking
  // renewal handoff rather than leaving a partially usable screen behind.
  useEffect(() => {
    const handleBlocked = (event: Event) => {
      const detail = (event as CustomEvent<{
        entitlement?: { renewal_url?: unknown };
        renewal_url?: unknown;
      }>).detail;
      const candidate = detail?.entitlement?.renewal_url ?? detail?.renewal_url;
      setSubscriptionBlocked({
        renewalUrl: typeof candidate === "string" && /^https:\/\//.test(candidate) ? candidate : null,
        messageKey: "vista.subscriptionAccessLost",
      });
    };
    window.addEventListener("optical:vista-subscription-required", handleBlocked);
    return () => window.removeEventListener("optical:vista-subscription-required", handleBlocked);
  }, []);
  return (
    <div className="crm-desktop flex min-h-screen flex-col bg-background">
      <header ref={headerRef} className="crm-app-header sticky top-0 z-40 border-b">
        <div className="crm-app-titlebar">
          <Link to="/" className="flex shrink-0 items-center gap-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
            <Glasses className="size-4" aria-hidden="true" />
            <span>{t("app.name")}</span>
          </Link>
          {user?.shop?.name && <span className="crm-app-shop">{user.shop.name}</span>}
          <span className="crm-app-language-tag">{language.toUpperCase()}</span>
        </div>
        <div className="crm-app-utilities">
          <div className="crm-app-utility-controls">
            {canAccessVerifiedAccount(user) &&
              user.shop?.status === "active" &&
              user.permissions.includes("notices.read") && (
                <NotificationDropdown />
              )}
            <LanguageToggle />
            <ThemeToggle />
            <UserDropdown />
          </div>
        </div>
        <HorizontalNav toolbarEnd={canSearchCustomers && !isCustomerModule ? <CustomerQuickSearch /> : undefined}>{canSearchCustomers && isCustomerWorkspace && <CustomerSelectionBand />}</HorizontalNav>
      </header>
      <main className="flex-1 p-4 sm:p-6">
        <Outlet context={recoveryContext} />
      </main>
      <Footer />
      <ThemeCustomizer />
      {subscriptionBlocked && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-label={t("vista.subscriptionRequired")}>
          <div className="w-full max-w-lg rounded-2xl border border-blue-100 bg-background p-6 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Vista Express 360</p>
            <h2 className="mt-2 text-2xl font-bold">{t("vista.subscriptionRenewalTitle")}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{t(subscriptionBlocked.messageKey)} {t("vista.subscriptionRenewalDescription")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {subscriptionBlocked.renewalUrl && <a className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow transition hover:bg-primary/90" href={subscriptionBlocked.renewalUrl}>{t("vista.manageSubscription")}</a>}
              <button type="button" className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-semibold shadow-sm transition hover:bg-accent" onClick={() => window.location.assign("/auth/login")}>{t("vista.returnToSignIn")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
