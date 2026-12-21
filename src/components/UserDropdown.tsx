import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { Repeat2 } from "lucide-react";
import { canAccessVerifiedAccount } from "../../../contracts/session";
import { OperatorSwitchDialog } from "./OperatorSwitchDialog";
import { useOperatorDraftWarning } from "@/auth/operator-drafts";
export function UserDropdown() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const opener = useRef<HTMLButtonElement>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const hasUnsaved = useOperatorDraftWarning();
  const canSwitch = canAccessVerifiedAccount(user) && user.shop?.status === "active";
  const [errorKey, setErrorKey] = useState<string | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={opener} variant="ghost" title={user?.name}>{canSwitch && <Repeat2 aria-hidden="true" />}
            {canSwitch ? t("operator.menu") : user?.name}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{canSwitch ? t("operator.active", { name: user?.name ?? "" }) : user?.email}</DropdownMenuLabel>
          {canSwitch && <DropdownMenuItem onSelect={() => setSwitchOpen(true)}>{t("operator.menu")}</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/account/security">{t("nav.accountSecurity")}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              void logout()
                .then(() => navigate("/auth/login"))
                .catch(() => setErrorKey("user.signOutFailed"));
            }}
          >
            {t("nav.signOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {canSwitch && <span className="crm-operator-active" title={t("operator.active", { name: user?.name ?? "" })}>{user?.name}</span>}
      {canSwitch && <OperatorSwitchDialog open={switchOpen} onOpenChange={setSwitchOpen} opener={opener} hasUnsaved={hasUnsaved} />}
      {errorKey && <span role="alert">{t(errorKey)}</span>}
    </>
  );
}
