import { useMemo, useState } from "react";
import { api } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CustomerPrivacyConsent } from "../../../../contracts/customers";

type Purpose = CustomerPrivacyConsent["purpose"];
type CommunicationConsent = { id: number; channel: "email"; purpose: "service" | "marketing"; granted: boolean; evidence: string; recorded_at: string };
const privacyPurposes: Array<{ purpose: Purpose; title: string; description: string }> = [
  { purpose: "privacy_notice", title: "Privacy notice", description: "Acknowledgement of the applicable privacy notice version." },
  { purpose: "data_processing", title: "Data processing", description: "Record the appropriate legal basis and documentary evidence." },
  { purpose: "profiling", title: "Profiling", description: "Optional profiling preference; record withdrawal immediately when requested." },
];

function ConsentCard({
  purpose,
  current,
  disabled,
  onSave,
}: {
  purpose: { purpose: Purpose; title: string; description: string };
  current?: CustomerPrivacyConsent;
  disabled: boolean;
  onSave: (value: { purpose: Purpose; granted: boolean; notice_version: string; legal_basis: string; evidence: string; version?: number }) => Promise<void>;
}) {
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
    <div className="flex items-center gap-2"><Checkbox id={`privacy-${purpose.purpose}`} checked={granted} disabled={disabled || busy} onCheckedChange={(value) => setGranted(value === true)} /><Label htmlFor={`privacy-${purpose.purpose}`}>Recorded as granted</Label></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor={`notice-${purpose.purpose}`}>Notice version</Label><Input id={`notice-${purpose.purpose}`} value={noticeVersion} maxLength={120} disabled={disabled || busy} onChange={(event) => setNoticeVersion(event.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`basis-${purpose.purpose}`}>Legal basis</Label><Input id={`basis-${purpose.purpose}`} value={legalBasis} maxLength={120} disabled={disabled || busy} onChange={(event) => setLegalBasis(event.target.value)} /></div>
    </div>
    <div className="space-y-1"><Label htmlFor={`evidence-${purpose.purpose}`}>Evidence</Label><Textarea id={`evidence-${purpose.purpose}`} value={evidence} maxLength={2000} disabled={disabled || busy} onChange={(event) => setEvidence(event.target.value)} placeholder="Source, date, operator or document reference" /></div>
    {current && <p className="text-xs text-muted-foreground">Last recorded: {new Date(current.recorded_at).toLocaleString()}</p>}
    {!disabled && <Button type="button" size="sm" disabled={busy || !noticeVersion.trim() || evidence.trim().length < 3} onClick={() => void save()}>{busy ? "Saving…" : "Save record"}</Button>}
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
  const [granted, setGranted] = useState(current?.granted ?? false);
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await onSave(purpose, granted, evidence); setEvidence(""); } finally { setBusy(false); }
  };
  return <div className="space-y-2 border-t pt-3 first:border-0 first:pt-0">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium capitalize">{purpose} email</p><p className="text-sm text-muted-foreground">{current ? `${current.granted ? "Granted" : "Withdrawn"} · ${new Date(current.recorded_at).toLocaleString()}` : "No preference recorded"}</p></div><div className="flex items-center gap-2"><Checkbox id={`communication-${purpose}`} checked={granted} disabled={disabled || busy} onCheckedChange={(value) => setGranted(value === true)} /><Label htmlFor={`communication-${purpose}`}>Granted</Label></div></div>
    {!disabled && <div className="flex flex-wrap items-end gap-2"><div className="min-w-64 flex-1 space-y-1"><Label htmlFor={`communication-evidence-${purpose}`}>Evidence</Label><Input id={`communication-evidence-${purpose}`} value={evidence} maxLength={2000} onChange={(event) => setEvidence(event.target.value)} placeholder="Source, date, operator or document reference" /></div><Button type="button" size="sm" disabled={busy || evidence.trim().length < 3} onClick={() => void save()}>{busy ? "Saving…" : "Save preference"}</Button></div>}
  </div>;
}

export default function CustomerPrivacyPanel({ customerId, canWrite, canManageCommunications }: { customerId: number; canWrite: boolean; canManageCommunications: boolean }) {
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
      setMessage(error instanceof Error ? error.message : "Unable to save the privacy record.");
    }
  };
  const updateCommunication = async (purpose: "service" | "marketing", granted: boolean, evidence: string) => {
    setMessage("");
    try {
      await api.post(`/customers/${customerId}/consents`, { channel: "email", purpose, granted, evidence: evidence.trim() });
      communications.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save the communication preference.");
    }
  };
  const communication = (purpose: "service" | "marketing") => communications.data?.data.find((row) => row.purpose === purpose);
  return <section className="space-y-5" aria-label="Privacy and consent records">
    <div><h2 className="text-lg font-semibold">Privacy and permissions</h2><p className="text-sm text-muted-foreground">Each change is versioned and retained in the customer audit history.</p></div>
    {privacy.error && <p role="alert" className="text-sm text-destructive">{privacy.error}</p>}
    {privacyPurposes.map((purpose) => <ConsentCard key={purpose.purpose} purpose={purpose} current={current.get(purpose.purpose)} disabled={!canWrite} onSave={savePrivacy} />)}
    {communications.error ? <p role="alert" className="text-sm text-destructive">{communications.error}</p> : <div className="space-y-3 rounded-md border p-4">
      <div><h3 className="font-medium">Communication preferences</h3><p className="text-sm text-muted-foreground">Service communications and marketing are managed independently. A marketing withdrawal cancels pending promotions.</p></div>
      {(["service", "marketing"] as const).map((purpose) => <CommunicationPreference key={purpose} purpose={purpose} current={communication(purpose)} disabled={!canManageCommunications} onSave={updateCommunication} />)}
    </div>}
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
  </section>;
}
