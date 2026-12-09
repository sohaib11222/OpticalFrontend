import { useState } from "react";
import { api } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import CustomerPicker from "@/components/customer-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomerFamilyMember } from "../../../../contracts/customers";

export default function CustomerFamilyPanel({ customerId, canWrite }: { customerId: number; canWrite: boolean }) {
  const family = useApiResource<{ data: CustomerFamilyMember[] }>(`/customers/${customerId}/family`);
  const [relatedCustomerId, setRelatedCustomerId] = useState<number | null>(null);
  const [relationship, setRelationship] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const link = async () => {
    if (!relatedCustomerId || !relationship.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      await api.post(`/customers/${customerId}/family`, {
        related_customer_id: relatedCustomerId,
        relationship: relationship.trim(),
      });
      setRelatedCustomerId(null);
      setRelationship("");
      family.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to link this family member.");
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (member: CustomerFamilyMember) => {
    setBusy(true);
    setMessage("");
    try {
      await api.request(`/customers/${customerId}/family/${member.id}`, { method: "DELETE" });
      family.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to remove this family link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-5" aria-label="Family members">
      <div>
        <h2 className="text-lg font-semibold">Family members</h2>
        <p className="text-sm text-muted-foreground">Link existing customer records; no health or billing data is duplicated.</p>
      </div>
      {family.error && <p role="alert" className="text-sm text-destructive">{family.error}</p>}
      {family.loading ? <p role="status">Loading family members…</p> : (
        <ul className="divide-y rounded-md border">
          {(family.data?.data ?? []).map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="font-medium">{member.related_customer.first_name} {member.related_customer.last_name}</p>
                <p className="text-sm text-muted-foreground">{member.relationship} · #{member.related_customer.id}</p>
              </div>
              {canWrite && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void unlink(member)}>Remove</Button>}
            </li>
          ))}
          {!family.loading && !family.data?.data.length && <li className="p-3 text-sm text-muted-foreground">No linked family members.</li>}
        </ul>
      )}
      {canWrite && (
        <div className="space-y-3 rounded-md border p-4">
          <h3 className="font-medium">Link family member</h3>
          <CustomerPicker id="family-member-customer" value={relatedCustomerId} onChange={setRelatedCustomerId} />
          <div className="space-y-1">
            <Label htmlFor="family-relationship">Relationship</Label>
            <Input id="family-relationship" value={relationship} maxLength={80} onChange={(event) => setRelationship(event.target.value)} placeholder="e.g. parent, child, spouse" />
          </div>
          <Button type="button" disabled={busy || !relatedCustomerId || !relationship.trim()} onClick={() => void link()}>
            {busy ? "Saving…" : "Link family member"}
          </Button>
        </div>
      )}
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
    </section>
  );
}
