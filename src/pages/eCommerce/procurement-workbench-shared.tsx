import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TranslateFn } from "@/i18n";
import type { Product } from "../../../../contracts/commerce";

export type Supplier = { id: number; code: string; name: string; kind: "supplier" | "laboratory" | "carrier"; contact_name?: string | null; email?: string | null; phone?: string | null; payment_terms?: string | null; vat_number?: string | null; tax_code?: string | null; address?: string | null; active: boolean; version: number };
export type Location = { id: number; code: string; name: string; location_type: string; is_default: boolean; active: boolean };
export type Batch = { id: number; product_id: number; location_id: number; lot_number: string; expires_on?: string | null; received_quantity: number; quantity_on_hand: number; status: string; product?: Pick<Product, "name" | "sku">; location?: Location };
export type PurchaseItem = { id: number; product_id: number; product_name: string; product_sku: string; ordered_quantity: number; received_quantity: number; returned_quantity: number; unit_cost_minor?: number; price_decimals: number; currency?: string; description?: string | null; vat_basis_points?: number | null; net_minor?: number | null; vat_minor?: number | null; gross_minor?: number | null; product: Product; batches?: Batch[] };
export type PurchaseOrder = { document_on?: string | null; company_snapshot?: Record<string,string|null> | null; supplier_snapshot?: Record<string,string|number|null> | null; payment_method?: string | null; payment_terms?: string | null; payment_due_on?: string | null; document_currency?: string | null; document_price_decimals?: number | null; net_minor?: number | null; vat_minor?: number | null; gross_minor?: number | null; id: number; number: string; status: string; supplier_id: number; location_id: number; expected_on?: string | null; invoice_number?: string | null; invoice_status?: string; notes?: string | null; version: number; supplier: Supplier; location: Location; items: PurchaseItem[] };
export type Transfer = { id: number; number: string; status: string; from_location_id: number; to_location_id: number; version: number; from_location: Location; to_location: Location };
export type Line = { product_id: number; quantity: number; unit_cost: string; description?: string | null; vat_basis_points?: number | null };

export const pageUrl = (path: string, params: Record<string, string> = {}) => path + "?" + new URLSearchParams({ page: "1", ...params });
export const money = (minor: number, decimals: number, language: string, currency = "EUR") => new Intl.NumberFormat(language, { style: "currency", currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(minor / 10 ** decimals);
export const status = (t: TranslateFn, value: string) => t(`inventoryOps.status.${value}`);
export const locationType = (t: TranslateFn, value: string) => t(`inventoryOps.locationType.${value}`);

export function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { const id = useId(); return <div><Label htmlFor={id}>{label}</Label><Input id={id} className="mt-2" value={value} onChange={(event) => onChange(event.target.value)} /></div>; }
