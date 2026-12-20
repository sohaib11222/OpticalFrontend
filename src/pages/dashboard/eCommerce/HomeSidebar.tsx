import { Link } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import "./home-overview.css";

const homeLinks = [
  ["ops.communications", "/communications", "communications.read"],
  ["ops.reminders", "/reminders", "reminders.read"],
  ["ops.followups", "/followups", "followups.read"],
  ["ops.employees", "/employees", "employees.read"],
  ["ops.audit", "/activity", "audit.read"],
  ["desktop.support", "/support", "support.read"],
] as const;

export function HomeSidebar({ current, refresh, busy }: { current: string; refresh: () => void; busy?: boolean }) {
  const { user } = useSession();
  const { t, language } = useTranslation();
  const can = (permission: string) => !!user?.permissions.includes(permission);
  return <aside className="crm-home-side" aria-label={t("nav.home")}>
    <h2 className="crm-home-band">{t("nav.home")}</h2>
    <nav className="crm-home-side-links" aria-label={t("home.sections")}>
      <Link to="/dashboard" aria-current={current === "/dashboard" ? "page" : undefined}>{t("home.overview")}</Link>
      {homeLinks.filter(([, , permission]) => can(permission)).map(([key, to]) =>
        <Link key={to} to={to} aria-current={to === current ? "page" : undefined}>{t(key)}</Link>)}
    </nav>
    <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.context")}</h2>
      <p>{user?.shop?.name ?? t("common.dash")}</p><p>{t(language === "it" ? "home.italian" : "home.english")}</p><p>{user?.shop?.timezone ?? "UTC"}</p>
    </section>
    <section className="crm-home-side-box"><h2 className="crm-home-band">{t("home.quickActions")}</h2>
      {can("customers.read") && <>
        <Link to="/customers">{t("customers.quickSearchLabel")}</Link>
        <Link to="/customer-workspace">{t("home.openSelection")}</Link>
      </>}
      <button type="button" onClick={refresh} disabled={busy}>{t("home.refreshList")}</button>
    </section>
  </aside>;
}
