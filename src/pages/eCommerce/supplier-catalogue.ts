export type CatalogueGroup = { warehouse_category: string; category_id: number | null };
export type PriceField = "A" | "B" | null;
export type VatBasis = "net" | "gross" | null;
export type CataloguePrices = {
  currency: string; scale: number; cost_field: PriceField; retail_field: PriceField;
  cost_vat_basis: VatBasis; retail_vat_basis: VatBasis; vat_basis_points: number | null; evidence: string;
};
export type CatalogueProfile = { version: number; groups: Record<string, CatalogueGroup>; brands: Record<string, string>; prices: CataloguePrices | null };
export type CatalogueItem = {
  id: number; supplier_id: number; source_key: string; barcode: string; product_id: number | null;
  name: string; brand: string | null; model: string; color: string; category_id: number | null;
  warehouse_category: string | null; warehouse_attributes: Record<string, string> | null;
  source_group: string; brand_code: string; size_code: string; colour_description: string;
  frame_size: string | number | null; bridge_size: string | number | null; temple_length: string | number | null;
  price_a_raw?: string; price_b_raw?: string; cost_minor?: number | null; retail_price_minor?: number | null;
  currency?: string | null; price_decimals?: number | null; vat_basis_points?: number | null;
  version: number; active: boolean; source_date: string;
};
export type CatalogueIssue = { row: number; source_key: string; barcode: string; message: string };
export type ImportCounts = { total: number; valid_ean: number; created: number; updated: number; unchanged: number; conflicts: number; price_exceptions: number };
export type CatalogueImport = {
  id: number; status: string; source_date: string; filename: string; hash: string; counts: ImportCounts;
  issues: CatalogueIssue[]; sample: (CatalogueItem & { action: string; row?: number; price_exception?: boolean })[]; groups: Record<string, number>;
  brands?: Record<string, number>; skip_purchase_prices?: boolean; skip_retail_prices?: boolean; profile_version: number; created_at?: string; committed_at?: string | null; created_by?: number; committed_by?: number | null;
};
export type CatalogueProfileResponse = { data: CatalogueProfile; suggested_groups: Record<string,string>; suggested_brands?: Record<string,number> };
export const catalogueGroups: Record<string, string> = {
  OPTICAL: "optical_frames", SUN: "sunglasses", "CLIP-ON": "accessories_spare_parts",
  "EYE ACC": "accessories_spare_parts", "AUD ACC": "accessories_spare_parts", "ELE ACC": "accessories_spare_parts",
  ELECTRO: "other_products", AUDIO: "other_products", "SNOW GO": "other_products", "MX GOGG": "other_products",
};
export function catalogueAccess(permissions: readonly string[] = [], role?: string | null) {
  const read = permissions.includes("suppliers.read");
  const cost = permissions.includes("financial.cost");
  const write = permissions.includes("suppliers.write");
  const action = (key: string) => !role?.startsWith("operator_") || permissions.includes(key);
  return {
    read,
    cost,
    history: read && cost,
    import: read && cost && write && action("suppliers.create") && action("suppliers.edit"),
    editProfile: read && cost && write && action("suppliers.create") && action("suppliers.edit"),
    receive: permissions.includes("stock.read") && permissions.includes("procurement.read") && permissions.includes("stock.write") && permissions.includes("procurement.write") && action("procurement.receive"),
  };
}
export const cataloguePath = (supplier: number, suffix = "") => "/suppliers/" + supplier + "/catalogue" + suffix;
export function supplierCatalogueUrl(supplier?: number, history = false) {
  const search = new URLSearchParams({section: history ? "catalogue-history" : "catalogue"});
  if (supplier && Number.isSafeInteger(supplier) && supplier > 0) search.set("supplier", String(supplier));
  return "/inventory/operations?" + search;
}
export function catalogueReceiptUrl(supplier: number, barcode?: string) {
  const params = new URLSearchParams({new:"1", supplier:String(supplier)});
  if (barcode) params.set("scan", barcode);
  return "/warehouse/deliveries?" + params;
}
export function positiveId(value: string | null | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const result = Number(value);
  return Number.isSafeInteger(result) && result > 0 ? result : undefined;
}
export function canCommitCatalogue(batch: CatalogueImport | null): boolean {
  return batch?.status === "preview" && batch.counts.conflicts === 0;
}
export function priceMappingValid(prices: CataloguePrices | null): boolean {
  if (!prices) return true;
  const mapped = prices.cost_field || prices.retail_field;
  if (!mapped) return true;
  return !!(/^[A-Z]{3}$/.test(prices.currency) && Number.isInteger(prices.scale) && prices.scale >= 0 && prices.scale <= 4
    && prices.vat_basis_points !== null && Number.isInteger(prices.vat_basis_points) && prices.vat_basis_points >= 0 && prices.vat_basis_points <= 10000
    && prices.evidence.trim() && (!prices.cost_field || prices.cost_vat_basis) && (!prices.retail_field || prices.retail_vat_basis)
    && (!prices.cost_field || !prices.retail_field || prices.cost_field !== prices.retail_field));
}
/** Invalid price rows may only be in the bounded sample rather than conflict issues. */
export function reportedCatalogueIssues(batch: CatalogueImport, zeroPriceMessage: string): CatalogueIssue[] {
  const issues = [...(batch.issues ?? [])];
  for (const row of batch.sample ?? []) {
    if ((row.price_exception || /^0+$/.test(row.price_a_raw ?? "") || /^0+$/.test(row.price_b_raw ?? "")) && row.row != null
        && !issues.some(issue => issue.row === row.row && issue.message === zeroPriceMessage)) {
      issues.push({row:row.row, source_key:row.source_key, barcode:row.barcode, message:zeroPriceMessage});
    }
  }
  return issues;
}
/** CSV safely preserves literal identifiers and disarms formula prefixes. */
export function catalogueIssuesCsv(issues: readonly CatalogueIssue[]): string {
  const cell = (value: unknown) => '"' + String(value ?? "").replace(/^\s*[=+\-@\t\r]/, (prefix) => "'" + prefix).replace(/"/g, '""') + '"';
  return "row,source_key,barcode,message\r\n" + issues.map(issue =>
    [issue.row, issue.source_key, issue.barcode, issue.message].map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Four video-reference categories; the final tab includes all non-lens accessories/other products. */
export const recordGroups = {
  frames:["optical_frames","sunglasses"], ophthalmic:["ophthalmic_lenses"], contact:["contact_lenses"], accessories:["contact_lens_solutions","accessories_spare_parts","other_products"],
} as const;
export type RecordGroup = keyof typeof recordGroups;
export function recordGroup(category?:string|null):RecordGroup|"" {
  return (Object.keys(recordGroups) as RecordGroup[]).find(group=>(recordGroups[group] as readonly string[]).includes(category??""))??"";
}
/** A barcode lookup must never choose the first fuzzy supplier-catalogue match. */
export function uniqueCatalogueBarcode<T extends Pick<CatalogueItem,"barcode">>(rows:readonly T[],term:string):T|undefined {
  const exact=term.trim(); if(!/^\d{8,14}$/.test(exact))return undefined;
  const canonical=exact.replace(/^0+/,"");if(!canonical)return undefined;
  const hits=rows.filter(row=>row.barcode===exact||(/^\d{8,14}$/.test(row.barcode)&&row.barcode.replace(/^0+/,"")===canonical));
  return hits.length===1?hits[0]:undefined;
}
