export const billingFields = ["billing_street_address", "billing_city", "billing_postal_code", "billing_country_code", "billing_municipality_id", "billing_province_code", "billing_name", "billing_fiscal_code"] as const;
export type BillingField = typeof billingFields[number];
type PersonalField = "street_address" | "city" | "postal_code" | "residence_country_code" | "residence_municipality_id" | "residence_province_code" | "first_name" | "last_name" | "fiscal_code";
type AddressValues = Record<BillingField | PersonalField, string>;
export function personalBillingValues(v: AddressValues): Record<BillingField, string> {
  return {
    billing_street_address: v.street_address ?? "", billing_city: v.city ?? "", billing_postal_code: v.postal_code ?? "",
    billing_country_code: v.residence_country_code ?? "", billing_municipality_id: v.residence_municipality_id ?? "", billing_province_code: v.residence_province_code ?? "",
    billing_name: [v.first_name, v.last_name].filter(Boolean).join(" ").trim(), billing_fiscal_code: v.fiscal_code ?? "",
  };
}
const locality: BillingField[] = ["billing_city", "billing_country_code", "billing_municipality_id", "billing_province_code", "billing_postal_code"];
// A different locality must not combine unrelated city IDs, province and CAP.
export function billingOverrideFields(key: BillingField): BillingField[] {
  return key !== "billing_postal_code" && locality.includes(key) ? locality : [key];
}
export function initialBillingOverrides(values: AddressValues, saved?: readonly string[] | null): Set<BillingField> {
  if (Array.isArray(saved)) return new Set(billingFields.filter(field => saved.includes(field)));
  const personal = personalBillingValues(values);
  const overrides = new Set<BillingField>();
  for (const key of billingFields) if (values[key] && values[key] !== personal[key])
    for (const field of billingOverrideFields(key)) overrides.add(field);
  return overrides;
}
export function synchronizedBilling<T extends AddressValues>(values: T, overrides: ReadonlySet<BillingField>): T {
  const result = { ...values };
  const personal = personalBillingValues(values);
  for (const field of billingFields) if (!overrides.has(field)) result[field] = personal[field];
  return result;
}
