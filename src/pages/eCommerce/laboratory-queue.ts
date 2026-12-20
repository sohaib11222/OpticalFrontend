import type { LaboratoryJob, LaboratoryStatus } from "../../../../contracts/commerce";

export const laboratoryStatuses = ["ordered", "in_progress", "quality_control", "ready", "delivered", "cancelled"] as const;
export type LaboratoryAction = "start" | "quality_check" | "mark_ready" | "deliver";
export const laboratoryNextAction: Partial<Record<LaboratoryStatus, LaboratoryAction>> = {
  ordered: "start", in_progress: "quality_check", quality_control: "mark_ready", ready: "deliver",
};

export function laboratoryStatus(value: string | null): LaboratoryStatus | "" {
  return laboratoryStatuses.find(status => status === value) ?? "";
}

export function laboratoryJobId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function canAdvanceLaboratory(action: LaboratoryAction, can: (permission: string) => boolean) {
  return action === "deliver"
    ? can("laboratory.deliver") && can("orders.fulfil")
    : can("laboratory.write");
}

export type LaboratoryPageFilters = { search: string; supplier: string; date: string };
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function filterLaboratoryPage(rows: readonly LaboratoryJob[], filters: LaboratoryPageFilters) {
  const query = fold(filters.search);
  return rows.filter(job => {
    if (filters.supplier && filters.supplier !== (job.laboratory_supplier_id == null ? "unassigned" : String(job.laboratory_supplier_id))) return false;
    if (filters.date && job.expected_on?.slice(0, 10) !== filters.date) return false;
    if (!query) return true;
    const customer = job.customer ? job.customer.first_name + " " + job.customer.last_name : "";
    return [job.number, job.order?.number, customer].some(value => value && fold(value).includes(query));
  });
}
