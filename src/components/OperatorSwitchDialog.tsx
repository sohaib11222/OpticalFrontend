import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError, type ApiEnvelope, type SessionUser } from "../../../contracts/session";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import "./operator-switch.css";

type Operator = { id: number; name: string; role: string; credential: "pin" | "password"; username?: string | null };
type Choices = { employees: Operator[]; trusted_until?: string | null; can_trust: boolean; store_code: string; };

export function OperatorSwitchDialog({ open, onOpenChange, opener, hasUnsaved }: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  opener: React.RefObject<HTMLButtonElement | null>;
  hasUnsaved: () => boolean;
}) {
  const pending = useRef(false);
  const change = (next: boolean) => { if (next || !pending.current) onOpenChange(next); };
  return <Dialog open={open} onOpenChange={change}>
    {open && <OperatorSwitchForm opener={opener} onClose={() => change(false)} hasUnsaved={hasUnsaved} pending={pending} />}
  </Dialog>;
}

function OperatorSwitchForm({ opener, onClose, hasUnsaved, pending }: {
  opener: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  pending: React.RefObject<boolean>;
  hasUnsaved: () => boolean;
}) {
  const { user, accept, completeOperatorSwitch } = useSession();
  const { t, language, translateError } = useTranslation();
  const [choices, setChoices] = useState<Choices>();
  const [query, setQuery] = useState("");
  const [remoteQuery, setRemoteQuery] = useState("");
  const [loadedQuery, setLoadedQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [reloading, setReloading] = useState(0);
  const active = useRef(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setRemoteQuery(query.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    active.current = true;
    const ctl = new AbortController();
    setBusy(true);
    api.request<ApiEnvelope<Choices>>("/auth/operators" + (remoteQuery ? "?search=" + encodeURIComponent(remoteQuery) : ""), { signal: ctl.signal })
      .then(({ data }) => { if (!ctl.signal.aborted) { setChoices(data); setLoadedQuery(remoteQuery); setError(""); setBusy(false); } })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) {
          setError(e instanceof ApiError ? translateError(e.message) : t("common.connectionFailed"));
          setBusy(false);
        }
      });
    return () => { ctl.abort(); active.current = false; };
  }, [remoteQuery, reloading, t, translateError]);
  const trusted = !!choices?.trusted_until && Date.parse(choices.trusted_until) > Date.now();
  const filtered = loadedQuery === query.trim() ? choices?.employees ?? [] : [];
  const target = filtered.find((op) => op.id === selected);
  const loadingChoices = !error && (busy || loadedQuery !== query.trim());
  const trust = async () => {
    pending.current = true;
    setError(""); setBusy(true);
    try {
      const { data } = await api.auth<ApiEnvelope<SessionUser>>("/operators/trust", { password: credential });
      accept(data);
      if (active.current) { setCredential(""); setReloading(n => n + 1); }
    } catch (e) {
      if (active.current) {
        setError(e instanceof ApiError ? translateError(e.message) : t("common.connectionFailed"));
        setCredential("");
        setBusy(false);
      }
    } finally { pending.current = false; }
  };
  const perform = async () => {
    if (!target || busy) return;
    pending.current = true;
    setError(""); setBusy(true);
    try {
      const { data } = await api.auth<ApiEnvelope<SessionUser>>("/operators/switch", { id: target.id, credential });
      completeOperatorSwitch(data);
    } catch (e) {
      if (active.current) {
        setConfirmDiscard(false);
        setCredential("");
        setError(e instanceof ApiError ? e.status === 429 ? t("operator.retryLater")
          : e.status === 422 ? t("operator.invalidCredential") : translateError(e.message) : t("common.connectionFailed"));
        setBusy(false);
      }
    } finally { pending.current = false; }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !credential) return;
    if (!trusted && choices?.can_trust) { void trust(); return; }
    if (!trusted || !target) return;
    if (!confirmDiscard && hasUnsaved()) { setConfirmDiscard(true); return; }
    void perform();
  };
  return <DialogContent className="crm-operator-dialog max-w-[470px]" data-operator-control=""
    onEscapeKeyDown={e => { if (busy && choices) e.preventDefault(); }}
    onInteractOutside={e => e.preventDefault()}
    onCloseAutoFocus={e => { e.preventDefault(); opener.current?.focus(); }}>
    <DialogHeader>
      <DialogTitle>{confirmDiscard ? t("operator.discardTitle") : t("operator.menu")}</DialogTitle>
      <DialogDescription>{confirmDiscard ? t("operator.discardHelp") : t("operator.active", { name: user?.name ?? "" })}</DialogDescription>
    </DialogHeader>
    <form onSubmit={submit} className="contents">
      <DialogBody aria-busy={busy}>
        {!confirmDiscard && <>
          {choices && <p className="crm-operator-context">{user?.shop?.name} · {t("operator.storeCode")}: <strong>{choices.store_code}</strong></p>}
          {choices && !trusted && (choices.can_trust ? <>
            <p className="crm-operator-band">{t("operator.trustTitle")}</p>
            <p>{t("operator.trustHelp")}</p>
            <div className="crm-operator-field">
              <Label htmlFor="operator-trust-password">{t("operator.currentPassword")}</Label>
              <Input id="operator-trust-password" type="password" autoComplete="current-password" required value={credential} onChange={e => setCredential(e.target.value)} />
            </div>
          </> : <p>{t("operator.trustNeeded")}</p>)}
          {trusted && <>
            <p>{t("operator.select")}</p>
            <div className="crm-operator-field"><Label htmlFor="operator-search">{t("operator.search")}</Label>
              <Input id="operator-search" type="search" value={query} onChange={e => { setQuery(e.target.value); setSelected(null); setCredential(""); setError(""); }} />
            </div>
            <div className="crm-operator-results"><table>
              <thead><tr><th scope="col">{t("operator.name")}</th><th scope="col">{t("operator.role")}</th></tr></thead>
              <tbody>{filtered.map(op => <tr key={op.id} className={selected === op.id ? "operator-row-selected" : undefined}><td><button type="button" aria-pressed={selected === op.id}
                onClick={() => { setSelected(op.id); setCredential(""); setError(""); }}>{op.name}</button></td><td>{t("ops." + op.role)}</td></tr>)}
                {!filtered.length && loadingChoices && <CrmLoadingRows columns={2} rows={3} />}
                {!filtered.length && !loadingChoices && !error && <tr><td colSpan={2}>{t("operator.empty")}</td></tr>}</tbody>
            </table></div>
            {target && <>
              <div className="crm-operator-field" key={target.id}><Label htmlFor="switch-credential">{t(target.credential === "pin" ? "operator.pin" : "operator.password")}</Label>
                <Input id="switch-credential" type="password" inputMode={target.credential === "pin" ? "numeric" : undefined}
                  autoComplete="off" maxLength={target.credential === "pin" ? 10 : 1024} minLength={target.credential === "pin" ? 6 : undefined}
                  pattern={target.credential === "pin" ? "[0-9]{6,10}" : undefined}
                  value={credential} required onChange={e => setCredential(target.credential === "pin" ? e.target.value.replace(/[^0-9]/g, "") : e.target.value)} /></div>
              {target.credential === "password" && <p>{t("operator.privileged")}</p>}
            </>}
            <p>{t("operator.trustedUntil", { time: new Date(choices!.trusted_until!).toLocaleTimeString(language === "it" ? "it-IT" : "en-GB", { hour: "2-digit", minute: "2-digit" }) })}</p>
          </>}
          {user?.store_code && <Link to="/account/security#operator-pin" onClick={onClose}>{t("operator.openSecurity")}</Link>}
        </>}
        {loadingChoices && <CrmLoading label={t("common.pleaseWait")} announcementOnly={trusted && !filtered.length} />}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy && !!choices} onClick={confirmDiscard ? () => { setConfirmDiscard(false); setCredential(""); } : onClose}>{t(confirmDiscard ? "operator.stay" : "common.cancel")}</Button>
        {!choices && error && <Button type="button" onClick={() => setReloading(n => n + 1)}>{t("common.retry")}</Button>}
        {choices && (trusted || choices.can_trust) && <Button type="submit" disabled={busy || !credential || (trusted && !target)}>{t(confirmDiscard ? "operator.discard" : trusted ? "operator.switch" : "operator.enable")}</Button>}
      </DialogFooter>
    </form>
  </DialogContent>;
}
