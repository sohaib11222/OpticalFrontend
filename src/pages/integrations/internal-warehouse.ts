
export const warehousePath = "/integrations/vista/internal-warehouse";
export const warehouseApi = "/internal-warehouse";
export type InternalWarehouseTab = "catalogue" | "cart" | "orders" | "receive" | "history";
export const warehouseTabs: InternalWarehouseTab[] = ["catalogue", "cart", "orders", "receive", "history"];
export const parseWarehouseTab = (value: string | null): InternalWarehouseTab => warehouseTabs.find(tab => tab === value) ?? "catalogue";

export type Envelope<T> = { data: T };
export type Paginator<T> = { data: T[]; current_page: number; last_page: number; total: number };
export type WarehouseAccess = {
  eligible: boolean; reason?: string; can_purchase: boolean; can_receive: boolean;
  pending_checkout_key?: string | null; pending_quote_fingerprint?: string | null; pending_can_retry?: boolean;
  renewal_url?: string | null; wallet_url?: string | null;
};
export type SourceCategory = { id: number; name: string; type: string };
export type SourceProduct = {
  id: number; warehouse_category_id: number; name: string; sku: string | null; description?: string | null;
  image_path?: string | null; image_url?: string | null; price: string | null; shipping_fee: string | null;
  stock_quantity: number; availability?: string; purchasable?: boolean; color?: string | null; temple_size?: string | null;
  lens_size?: string | null; bridge_size?: string | null; details?: Record<string, unknown> | null;
  category?: SourceCategory;
};
export type ProductListing = { products: Paginator<SourceProduct>; categories: SourceCategory[]; cart_count: number };
export type CartLine = { id: number; warehouse_product_id: number; quantity: number; purchasable?: boolean; product?: SourceProduct | null };
export type Cart = { cart: { id: number }; items: CartLine[]; subtotal: string; shipping_fee: string; total: string; currency: string; can_checkout?: boolean; };
export type Quote = Cart & { quote_fingerprint: string; wallet_available: string; shipping_address: { business_address: string; store_name: string } | null };
export type SourceSnapshot = { category?: SourceCategory | null; color?: string | null; temple_size?: string | null; lens_size?: string | null; bridge_size?: string | null; details?: Record<string, unknown> | null; description?: string | null; image_url?: string | null; shipping_fee?: string | null; sku?: string; name?: string };
export type SourceOrderLine = {
  id: number; warehouse_product_id?: number | null; product_name: string; sku: string; image_path?: string | null;
  unit_price: string; quantity: number; line_total: string; product_snapshot?: SourceSnapshot | null;
};
export type SourceOrder = {
  id: number; order_number: string; store_id: number; status: string; payment_status: string; subtotal: string; shipping_fee: string; total: string; currency?: string;
  shipping_address?: { business_address?: string; store_name?: string } | null; tracking_number?: string | null; shipping_carrier?: string | null; shipping_notes?: string | null;
  paid_at?: string | null; delivered_at?: string | null; cancelled_at?: string | null; created_at: string; items?: SourceOrderLine[]; received_quantity?: number; outstanding_quantity?: number;
};
export type PurchaseIntent = { key: string; fingerprint: string; canRetry: boolean };
export type CheckoutStatus = { state: "committed" | "not_found" | "pending" | "failed"; order?: SourceOrder; quote_fingerprint?: string; can_retry?: boolean; };
export type Candidate = { id: number; name: string; sku: string; barcode?: string | null; warehouse_category?: string | null; brand?: string | null; model?: string | null; color?: string | null; warehouse_attributes?: Record<string, unknown> | null; status?: string; };
export type ReceiveLine = {
  order_item_id: number; warehouse_product_id?: number | null; sku: string; product_name: string;
  ordered: number; received: number; outstanding: number; returned?: number; mapped_product_id?: number | null;
  mapping_status: "mapped" | "candidate" | "review_required"; mapping_reason?: string | null; unit_price?: string | null; candidates: Candidate[]; snapshot?: SourceSnapshot | null;
};
export type Place = { id: number; name: string };
export type Receipt = {
  id: number; order_id: number; order_number: string; source_type: "supplier_delivery" | "purchase_order"; source_id: number; reference?: string | null;
  received_on: string; location?: Place | string | null; supplier?: Place | string | null; quantity_total: number; returned_quantity_total?: number;
  operator_name?: string | null; created_at?: string; lines?: Array<Record<string, unknown>>;
};
export type Receiving = {
  order_id: number; order_number: string; eligible: boolean; reason?: string | null; lines: ReceiveLine[];
  locations: Place[]; suppliers: Place[]; existing_receipts: Receipt[];
};
export type ReceiptDraftLine = { order_item_id: number; product_id: number | null; quantity: string; identity_confirmed: boolean; identity_reference: string; unit_cost: string; vat: string; lot_number: string; expires_on: string; discrepancy_note: string };
export type ReceiptDraft = { supplier_id: string; location_id: string; received_on: string; document_number: string; document_date: string; declared_quantity: string; physical_confirmed: boolean; evidence_reference: string; notes: string; lines: ReceiptDraftLine[] };
export function moneyCents(amount: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount.trim())) return null;
  const [whole, decimal = ""] = amount.trim().split(".");
  const result = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(result) ? result : null;
}
export function positiveQuantity(value: string | number, max: number): number | null {
  const lexical = String(value);
  if (!/^[1-9]\d*$/.test(lexical)) return null;
  const quantity = Number(lexical);
  return Number.isSafeInteger(quantity) && quantity <= max ? quantity : null;
}
export function quoteAffordable(quote: Pick<Quote, "total" | "wallet_available" | "shipping_address" | "items" | "quote_fingerprint">): boolean {
  const total = moneyCents(quote.total), available = moneyCents(quote.wallet_available);
  return total !== null && available !== null && available >= total && !!quote.shipping_address?.business_address?.trim()
    && quote.items.length > 0 && /^[a-f0-9]{64}$/i.test(quote.quote_fingerprint);
}
export function canReceiveOrder(order: Pick<SourceOrder, "status" | "payment_status">) {
  return order.status === "delivered" && order.payment_status === "paid";
}
export function beginReceipt(order: Receiving, date: string): ReceiptDraft {
  return {
    supplier_id: "", location_id: "", received_on: date, document_number: "", document_date: "", declared_quantity: "", physical_confirmed: false, evidence_reference: "", notes: "",
    lines: order.lines.map(line => ({ order_item_id: line.order_item_id, product_id: line.mapping_status === "mapped" ? line.mapped_product_id ?? null : null,
      quantity: "0", identity_confirmed: false, identity_reference: "", unit_cost: "", vat: "", lot_number: "", expires_on: "", discrepancy_note: "" })),
  };
}
export function parseVat(value: string): number | null {
  const units = moneyCents(value.replace(",", "."));
  return units !== null && units <= 10000 ? units : null;
}
export function receiptPayload(draft: ReceiptDraft, order: Receiving, key: string) {
  if (!order.eligible || !draft.supplier_id || !draft.location_id || !draft.received_on || draft.evidence_reference.trim().length < 3 || !draft.physical_confirmed
      || (!!draft.document_number.trim() !== !!draft.document_date)) return null;
  if (!order.suppliers.some(item => item.id === Number(draft.supplier_id)) || !order.locations.some(item => item.id === Number(draft.location_id))) return null;
  const lines = draft.lines.filter(line => line.quantity !== "0" && line.quantity !== "");
  if (!lines.length) return null;
  const seen = new Set<number>(); const seenProducts=new Set<number>();
  const mapped = [];
  for (const line of lines) {
    const source = order.lines.find(item => item.order_item_id === line.order_item_id);
    const qty = source && positiveQuantity(line.quantity, source.outstanding);
    const cost = line.unit_cost.replace(",", ".").trim();
    const vat = line.vat.trim() ? parseVat(line.vat) : null;
    if (!qty || !line.product_id || !line.identity_confirmed || line.identity_reference.trim().length < 3 || moneyCents(cost) === null || (line.vat.trim() && vat === null)
      || (draft.document_number.trim() && vat === null) || seen.has(line.order_item_id) || seenProducts.has(line.product_id) || (line.expires_on && line.expires_on<draft.received_on) || (line.discrepancy_note.trim().length>0 && line.discrepancy_note.trim().length<3)) return null;
    seen.add(line.order_item_id); seenProducts.add(line.product_id);
    mapped.push({ order_item_id: line.order_item_id, product_id: line.product_id, quantity: qty, identity_confirmed: true, identity_reference: line.identity_reference.trim(),
      unit_cost: cost, ...(vat !== null ? { vat_basis_points: vat } : {}),
      ...(line.lot_number.trim() ? { lot_number: line.lot_number.trim() } : {}),
      ...(line.expires_on ? { expires_on: line.expires_on } : {}),
      ...(line.discrepancy_note.trim() ? { discrepancy_note: line.discrepancy_note.trim() } : {}) });
  }
  const declared=draft.declared_quantity.trim()?positiveQuantity(draft.declared_quantity,100000000):null; if(draft.document_date&&draft.document_date>draft.received_on)return null; if(draft.declared_quantity.trim()&&(!draft.document_number.trim()||declared===null||(declared!==mapped.reduce((sum,line)=>sum+line.quantity,0)&&draft.notes.trim().length<3)))return null;
  return { creation_key: key, supplier_id: Number(draft.supplier_id), location_id: Number(draft.location_id),
    received_on: draft.received_on, physical_confirmed: true, evidence_reference: draft.evidence_reference.trim(),
    ...(draft.document_number.trim() ? { document_number: draft.document_number.trim(), document_date: draft.document_date } : {}),
    ...(declared!==null?{declared_quantity:declared}:{}), ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}), lines: mapped };
}
export function safePhotoUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  // Only display absolute HTTPS or explicit loopback HTTP development images. No file/data/javascript URIs.
  try {
    const url = new URL(value);
    return !url.username && !url.password && (url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))) ? url.href : undefined;
  } catch { return undefined; }
}
export function accessReason(reason: string | undefined, italian: boolean): string {
  switch(reason) {
  case "permission_required": return italian ? "Non hai i permessi richiesti. Contatta l'amministratore del negozio." : "You do not have the required permissions. Contact your shop administrator.";
  case "connection_required":
  case "reconnect_required": return italian ? "Collega o riconnetti il tuo account venditore Vista Express." : "Connect or reconnect your Vista Express seller account.";
  case "subscription_required": return italian ? "È richiesto un abbonamento Vista Express 360 attivo e idoneo." : "An eligible active Vista Express 360 subscription is required.";
  case "provider_unavailable": return italian ? "Vista Express non è disponibile. Riprova prima di procedere." : "Vista Express is unavailable. Retry before continuing.";
  default: return italian ? "L'accesso al magazzino interno non è disponibile." : "Internal Warehouse access is unavailable.";
  }
}




