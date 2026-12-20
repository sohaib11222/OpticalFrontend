import { isSupportedCountry, parsePhoneNumber } from "react-phone-number-input/max";
import type { Country } from "react-phone-number-input/max";
import type { Customer } from "../../../contracts/customers";

export const CUSTOMER_CELLULAR_FIELD = "Optical CRM mobile";
type CustomerCellular = Pick<Customer, "custom_fields" | "residence_country_code">;

/** Normalize only the value saved in Cellular, never the telephone fields. */
export function customerCellularE164(customer: CustomerCellular, shopCountry?: string | null): string | null {
  const value = customer.custom_fields?.[CUSTOMER_CELLULAR_FIELD];
  if (typeof value !== "string") return null;
  const saved = value.trim();
  // Punctuation for display is allowed; extensions, multiple values, and
  // arbitrary text are not valid destinations.
  if (!/^\+?[0-9().\s-]+$/.test(saved)) return null;
  const digits = saved.replace(/\D/g, "");
  if (!digits) return null;

  if (saved.startsWith("+") || digits.startsWith("00")) {
    const e164 = "+" + (saved.startsWith("+") ? digits : digits.slice(2));
    const phone = parsePhoneNumber(e164);
    return phone?.isValid() && phone.number === e164 ? phone.number : null;
  }

  const country = [customer.residence_country_code, shopCountry]
    .map((entry) => entry?.trim().toUpperCase() as Country | undefined)
    .find((entry): entry is Country => !!entry && isSupportedCountry(entry));
  if (!country) return null;
  const phone = parsePhoneNumber(digits, country);
  if (!phone?.isValid() || phone.country !== country) return null;
  // The parser may infer an omitted "+" when the national input starts with
  // the country calling code. Accept only the actual national digit forms.
  if (digits !== phone.nationalNumber && digits !== phone.formatNational().replace(/\D/g, "")) return null;
  return phone.number;
}
