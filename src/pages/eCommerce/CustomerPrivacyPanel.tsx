import { useMemo, useState } from "react";
import { api } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import type { CustomerPrivacyConsent } from "../../../../contracts/customers";

type Purpose = CustomerPrivacyConsent["purpose"];
type CommunicationConsent = { id: number; channel: "email"; purpose: "service" | "marketing"; granted: boolean; evidence: string; recorded_at: string };
type PrivacyPurpose = { purpose: Purpose; title: string; description: string };

function ConsentCard({
  purpose,
  current,
  disabled,
  onSave,
}: {
  purpose: PrivacyPurpose;
  current?: CustomerPrivacyConsent;
  disabled: boolean;
  onSave: (value: { purpose: Purpose; granted: boolean; notice_version: string; legal_basis: string; evidence: string; version?: number }) => Promise<void>;
}) {
  const { t, formatDateTime } = useTranslation();
  const [granted, setGranted] = useState(current?.granted ?? false);
  const [noticeVersion, setNoticeVersion] = useState(current?.notice_version ?? "");
  const [legalBasis, setLegalBasis] = useState(current?.legal_basis ?? "");
  const [evidence, setEvidence] = useState(current?.evidence ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await onSave({ purpose: purpose.purpose, granted, notice_version: noticeVersion, legal_basis: legalBasis, evidence, version: current?.version });
    } finally {
      setBusy(false);
    }
  };
  return <div className="space-y-3 rounded-md border p-4">
    <div><h3 className="font-medium">{purpose.title}</h3><p className="text-sm text-muted-foreground">{purpose.description}</p></div>
    <div className="flex items-center gap-2"><Checkbox id={`privacy-${purpose.purpose}`} checked={granted} disabled={disabled || busy} onCheckedChange={(value) => setGranted(value === true)} /><Label htmlFor={`privacy-${purpose.purpose}`}>{t("privacy.grantedRecorded")}</Label></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor={`notice-${purpose.purpose}`}>{t("privacy.noticeVersion")}</Label><Input id={`notice-${purpose.purpose}`} value={noticeVersion} maxLength={120} disabled={disabled || busy} onChange={(event) => setNoticeVersion(event.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`basis-${purpose.purpose}`}>{t("privacy.legalBasis")}</Label><Input id={`basis-${purpose.purpose}`} value={legalBasis} maxLength={120} disabled={disabled || busy} onChange={(event) => setLegalBasis(event.target.value)} /></div>
    </div>
    <div className="space-y-1"><Label htmlFor={`evidence-${purpose.purpose}`}>{t("privacy.evidence")}</Label><Textarea id={`evidence-${purpose.purpose}`} value={evidence} maxLength={2000} disabled={disabled || busy} onChange={(event) => setEvidence(event.target.value)} placeholder={t("privacy.evidencePlaceholder")} /></div>
    {current && <p className="text-xs text-muted-foreground">{t("privacy.lastRecorded", { date: formatDateTime(current.recorded_at) })}</p>}
    {!disabled && <Button type="button" size="sm" disabled={busy || !noticeVersion.trim() || evidence.trim().length < 3} onClick={() => void save()}>{busy ? t("common.saving") : t("privacy.saveRecord")}</Button>}
  </div>;
}

function CommunicationPreference({
  purpose,
  current,
  disabled,
  onSave,
}: {
  purpose: "service" | "marketing";
  current?: CommunicationConsent;
  disabled: boolean;
  onSave: (purpose: "service" | "marketing", granted: boolean, evidence: string) => Promise<void>;
}) {
  const { t, formatDateTime } = useTranslation();
  const [granted, setGranted] = useState(current?.granted ?? false);
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await onSave(purpose, granted, evidence); setEvidence(""); } finally { setBusy(false); }
  };
  return <div className="space-y-2 border-t pt-3 first:border-0 first:pt-0">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{purpose === "service" ? t("privacy.serviceEmail") : t("privacy.marketingEmail")}</p><p className="text-sm text-muted-foreground">{current ? `${current.granted ? t("privacy.granted") : t("privacy.withdrawn")} · ${formatDateTime(current.recorded_at)}` : t("privacy.none")}</p></div><div className="flex items-center gap-2"><Checkbox id={`communication-${purpose}`} checked={granted} disabled={disabled || busy} onCheckedChange={(value) => setGranted(value === true)} /><Label htmlFor={`communication-${purpose}`}>{t("privacy.granted")}</Label></div></div>
    {!disabled && <div className="flex flex-wrap items-end gap-2"><div className="min-w-64 flex-1 space-y-1"><Label htmlFor={`communication-evidence-${purpose}`}>{t("privacy.evidence")}</Label><Input id={`communication-evidence-${purpose}`} value={evidence} maxLength={2000} onChange={(event) => setEvidence(event.target.value)} placeholder={t("privacy.evidencePlaceholder")} /></div><Button type="button" size="sm" disabled={busy || evidence.trim().length < 3} onClick={() => void save()}>{busy ? t("common.saving") : t("privacy.savePreference")}</Button></div>}
  </div>;
}

export default function CustomerPrivacyPanel({ customerId, canWrite, canManageCommunications }: { customerId: number; canWrite: boolean; canManageCommunications: boolean }) {
  const { t, translateError } = useTranslation();
  const privacy = useApiResource<{ data: CustomerPrivacyConsent[]; history: unknown[] }>(`/customers/${customerId}/privacy`);
  const communications = useApiResource<{ data: CommunicationConsent[] }>(`/customers/${customerId}/consents`);
  const [message, setMessage] = useState("");
  const current = useMemo(() => new Map((privacy.data?.data ?? []).map((item) => [item.purpose, item])), [privacy.data]);
  const savePrivacy = async (value: { purpose: Purpose; granted: boolean; notice_version: string; legal_basis: string; evidence: string; version?: number }) => {
    setMessage("");
    try {
      await api.post(`/customers/${customerId}/privacy`, value);
      privacy.reload();
    } catch (error) {
      setMessage(error instanceof Error ? translateError(error.message) : t("privacy.saveFailed"));
    }
  };
  const updateCommunication = async (purpose: "service" | "marketing", granted: boolean, evidence: string) => {
    setMessage("");
    try {
      await api.post(`/customers/${customerId}/consents`, { channel: "email", purpose, granted, evidence: evidence.trim() });
      communications.reload();
    } catch (error) {
      setMessage(error instanceof Error ? translateError(error.message) : t("privacy.preferenceFailed"));
    }
  };
  const communication = (purpose: "service" | "marketing") => communications.data?.data.find((row) => row.purpose === purpose);
  const privacyPurposes: PrivacyPurpose[] = [
    { purpose: "privacy_notice", title: t("privacy.notice"), description: t("privacy.noticeDescription") },
    { purpose: "data_processing", title: t("privacy.processing"), description: t("privacy.processingDescription") },
    { purpose: "profiling", title: t("privacy.profiling"), description: t("privacy.profilingDescription") },
  ];
  return <section className="space-y-5" aria-label={t("privacy.aria")}>
    <div><h2 className="text-lg font-semibold">{t("privacy.title")}</h2><p className="text-sm text-muted-foreground">{t("privacy.description")}</p></div>
    {privacy.error && <p role="alert" className="text-sm text-destructive">{t("privacy.loadFailed")}</p>}
    {privacyPurposes.map((purpose) => <ConsentCard key={purpose.purpose} purpose={purpose} current={current.get(purpose.purpose)} disabled={!canWrite} onSave={savePrivacy} />)}
    {communications.error ? <p role="alert" className="text-sm text-destructive">{t("privacy.preferencesLoadFailed")}</p> : <div className="space-y-3 rounded-md border p-4">
      <div><h3 className="font-medium">{t("privacy.preferences")}</h3><p className="text-sm text-muted-foreground">{t("privacy.preferencesDescription")}</p></div>
      {(["service", "marketing"] as const).map((purpose) => <CommunicationPreference key={purpose} purpose={purpose} current={communication(purpose)} disabled={!canManageCommunications} onSave={updateCommunication} />)}
    </div>}
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
  </section>;
}
