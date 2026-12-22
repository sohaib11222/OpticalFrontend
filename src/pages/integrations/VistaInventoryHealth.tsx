import { CrmLoading } from "@/components/ui/crm-loading";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import "./vista-inventory-health.css";

type InventoryMode = "allocated" | "synchronized";
type InventoryHealth = {
  mode: InventoryMode;
  synchronization_available: boolean;
  last_checked_at?: string | null;
  outbox_pending: number;
  idempotent_events: number;
  publications: {
    publication_id: number;
    sku?: string | null;
    name?: string | null;
    available_minor_units: number;
    allocated_to_marketplace: number;
    visible: boolean;
  }[];
};

export default function VistaInventoryHealth({ canWrite, canReconcile }: { canWrite: boolean; canReconcile: boolean }) {
  const { t, formatDateTime, translateError } = useTranslation();
  const health = useApiResource<{ data: InventoryHealth }>("/integrations/vista/inventory-health");
  const data = health.data?.data;
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  async function update(action: "reconcile" | "mode") {
    if (lock.current || health.loading || health.error || !data) return;
    if (action === "reconcile" ? !canReconcile : !canWrite || !data.synchronization_available) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setResult("");
    try {
      if (action === "reconcile") {
        await api.post("/integrations/vista/reconcile-inventory");
      } else {
        const mode: InventoryMode = data.mode === "allocated" ? "synchronized" : "allocated";
        await api.request("/integrations/vista/inventory-mode", { method: "PATCH", body: JSON.stringify({ mode }) });
      }
      const message = t(action === "reconcile" ? "vistaHealth.reconciled" : "vistaHealth.modeUpdated");
      health.reload();
      setResult(message);
      toast.success(message);
    } catch (cause) {
      setError(cause instanceof Error ? translateError(cause.message) :
        t(action === "reconcile" ? "vistaHealth.reconcileFailed" : "vistaHealth.modeFailed"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const synchronized = data?.mode === "synchronized";
  const mutationDisabled = busy || health.loading || Boolean(health.error) || !data;
  return <>
    <section className="crm-home-center vista-health" aria-labelledby="vista-health-title">
      <h1 id="vista-health-title" className="crm-home-band">{t("vistaHealth.vista")} / {t("vistaHealth.title")}</h1>
      <div className="crm-home-content vista-health-body" aria-busy={health.loading || busy}>
        {health.loading && !data && <CrmLoading label={t("vistaHealth.loading")} />}
        {health.error && <p className="vista-health-alert" role="alert">{translateError(health.error)}</p>}
        {error && <p className="vista-health-alert" role="alert">{error}</p>}
        {data && <>
          <dl className="vista-health-summary">
            <div><dt>{t("vistaHealth.mode")}</dt><dd>{t(synchronized ? "vistaHealth.synchronized" : "vistaHealth.allocated")}</dd></div>
            <div><dt>{t("vistaHealth.synchronization")}</dt><dd>{t(data.synchronization_available ? "vistaHealth.available" : "vistaHealth.unavailable")}</dd></div>
            <div><dt>{t("vistaHealth.lastCheck")}</dt><dd>{data.last_checked_at ? formatDateTime(data.last_checked_at) : t("vistaHealth.never")}</dd></div>
          </dl>
          <p className="vista-health-notice">{t("vistaHealth.permissions")}</p>
          <section className="vista-health-panel" aria-labelledby="vista-health-mode">
            <h2 id="vista-health-mode" className="crm-home-band">{t(synchronized ? "vistaHealth.syncMode" : "vistaHealth.allocatedMode")}</h2>
            <div className="vista-health-copy">
              <strong>{t(synchronized ? "vistaHealth.syncDetail" : "vistaHealth.allocationDetail")}</strong>
              <p>{t(data.synchronization_available ? "vistaHealth.providerEvents" : "vistaHealth.noPool")}</p>
              {canWrite && <button type="button" className="vista-health-button"
                disabled={mutationDisabled || !data.synchronization_available}
                aria-describedby={!data.synchronization_available ? "vista-health-provider-gate" : undefined}
                onClick={() => void update("mode")}>
                {t(synchronized ? "vistaHealth.useAllocated" : "vistaHealth.enableSync")}
              </button>}
              {!data.synchronization_available && <p id="vista-health-provider-gate">{t("vistaHealth.providerGate")}</p>}
            </div>
          </section>
          <section className="vista-health-panel" aria-labelledby="vista-health-outbox">
            <h2 id="vista-health-outbox" className="crm-home-band">{t("vistaHealth.outbox")}</h2>
            <div className="vista-health-table">
              <table aria-labelledby="vista-health-outbox">
                <thead><tr><th scope="col">{t("vistaHealth.state")}</th><th scope="col">{t("vistaHealth.count")}</th></tr></thead>
                <tbody>
                  <tr><th scope="row">{t("vistaHealth.pending")}</th><td>{data.outbox_pending}</td></tr>
                  <tr><th scope="row">{t("vistaHealth.eventLedger")}</th><td>{data.idempotent_events}</td></tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="vista-health-panel" aria-labelledby="vista-health-reconciliation">
            <h2 id="vista-health-reconciliation" className="crm-home-band">{t("vistaHealth.reconciliation")}</h2>
            <div className="vista-health-copy">
              <strong>{t("vistaHealth.reconcileDetail")}</strong>
              <p>{t("vistaHealth.noMovement")}</p>
              {result && <p role="status">{result}</p>}
            </div>
          </section>
          <section className="vista-health-panel" aria-labelledby="vista-health-allocations">
            <h2 id="vista-health-allocations" className="crm-home-band">{t("vistaHealth.allocations")}</h2>
            {data.publications.length ? <div className="vista-health-table">
              <table aria-labelledby="vista-health-allocations">
                <thead><tr><th scope="col">{t("vistaHealth.product")}</th><th scope="col">{t("vistaHealth.availableInShop")}</th><th scope="col">{t("vistaHealth.allocatedToMarketplace")}</th><th scope="col">{t("vistaHealth.publication")}</th></tr></thead>
                <tbody>{data.publications.map(item => <tr key={item.publication_id}>
                  <th scope="row">{item.name || t("vistaHealth.product")}{item.sku && <small>{item.sku}</small>}</th>
                  <td>{item.available_minor_units}</td><td>{item.allocated_to_marketplace}</td>
                  <td>{t(item.visible ? "vistaHealth.visible" : "vistaHealth.hidden")}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="vista-health-copy">{t("vistaHealth.noAllocations")}</p>}
          </section>
        </>}
      </div>
    </section>
    <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
      <h2 className="crm-home-band">{t("desktop.actions")}</h2>
      <button type="button" disabled={busy || health.loading} onClick={() => { setError(""); setResult(""); health.reload(); }}>{t("vistaHealth.refresh")}</button>
      {canReconcile && <button type="button" disabled={mutationDisabled} onClick={() => void update("reconcile")}>{t("vistaHealth.reconcile")}</button>}
    </aside>
  </>;
}
