import "./customer-desktop.css";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "@/i18n";
import CustomerDetails from "./CustomerDetails";

/** The Customers navigation band owns selection; the workspace only renders
 * the chosen profile. A URL is the source of truth, including Back/Forward. */
export default function CustomerWorkspace() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const rawId = searchParams.get("customer");
  const customerId = rawId && /^[0-9]+$/.test(rawId) ? Number(rawId) : null;

  return (
    <div className="crm-customer-surface crm-customer-workspace">
      {customerId && Number.isSafeInteger(customerId)
        ? <CustomerDetails key={customerId} customerId={customerId} embedded />
        : <p className="px-2 py-2 text-xs text-muted-foreground">{t("customers.workspaceSelectHint")}</p>}
    </div>
  );
}
