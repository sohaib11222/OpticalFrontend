import { cn } from "@/lib/utils";
import "./crm-loading.css";

type LoadingVariant = "inline" | "page" | "panel";

export function CrmLoading({ label, variant = "inline", announcementOnly = false, className }: {
  label: string; variant?: LoadingVariant; announcementOnly?: boolean; className?: string;
}) {
  return <div className={cn(announcementOnly ? "sr-only" : "crm-loading crm-loading-" + variant, className)}
    role="status" aria-atomic="true" data-crm-loading={variant}>
    <span className="crm-loading-marker" aria-hidden="true" />
    <span>{label}</span>
    {!announcementOnly && variant !== "inline" && <div className="crm-loading-preview" aria-hidden="true">
      <span /><span /><span />
    </div>}
  </div>;
}

export function CrmLoadingRows({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return <>{Array.from({ length: rows }, (_, row) => <tr key={row} aria-hidden="true" className="crm-loading-row">
    {Array.from({ length: columns }, (_, column) => <td key={column}><span /></td>)}
  </tr>)}</>;
}

/** Keep the action name and its width stable; callers retain their own busy/disable policy. */
export function CrmLoadingAction({ label, busy }: {
  label: string; busy: boolean;
}) {
  return <><span className="crm-loading-action" data-pending={busy || undefined} aria-hidden="true" />{label}</>;
}

export function CrmLoadingValue() {
  return <span className="crm-loading-value" aria-hidden="true" />;
}
