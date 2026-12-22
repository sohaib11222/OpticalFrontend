import { useEffect, useRef } from "react";
import { ArrowLeft, FileQuestion, Home } from "lucide-react";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { canAccessVerifiedAccount } from "../../../contracts/session";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { recoveryDestination, recoveryHome, safeRecoveryBack, type ShopRecoveryContext } from "@/lib/shop-route-recovery";
import "./not-found-desktop.css";

export default function NotFound() {
  const { t } = useTranslation();
  const { user } = useSession();
  const { pathname } = useLocation();
  const context = useOutletContext<ShopRecoveryContext | null>();
  const heading = useRef<HTMLHeadingElement>(null);
  const allowed = canAccessVerifiedAccount(user) && user?.shop?.status === "active" ? user.permissions : [];
  const home = recoveryHome(allowed);
  const candidate = recoveryDestination(pathname, allowed);
  const module = candidate?.to !== home ? candidate : null;
  const past = safeRecoveryBack(context?.lastRecoveryPath, allowed);
  const back = past !== home && past !== module?.to ? past : null;
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [pathname]);

  return <section className="crm-not-found" aria-labelledby="shop-not-found-title">
    <div className="crm-not-found-band">
      {module && <span aria-hidden="true">{t(module.label)} / </span>}{t("notFound.section")}
    </div>
    <section className="crm-not-found-card">
      <h1 className="crm-not-found-band" id="shop-not-found-title" tabIndex={-1} ref={heading}>
        <FileQuestion aria-hidden="true"/>{t("notFound.section")}
      </h1>
      <div className="crm-not-found-content">
        <strong className="crm-not-found-code" aria-label="404">404</strong>
        <div>
          <h2>{t("notFound.title")}</h2>
          <p>{t("notFound.message")}</p>
          <nav className="crm-not-found-actions" aria-label={t("notFound.actions")}>
            {module && <Link to={module.to} replace className="crm-not-found-primary">
              <ArrowLeft aria-hidden="true"/>{t("notFound.returnModule", { module: t(module.label) })}
            </Link>}
            <Link to={home} replace className={!module ? "crm-not-found-primary" : undefined}>
              <Home aria-hidden="true"/>{t(home === "/" ? "notFound.accountHome" : "notFound.goHome")}
            </Link>
            {back && <Link to={back} replace>{t("notFound.goBack")}</Link>}
          </nav>
        </div>
      </div>
    </section>
  </section>;
}
