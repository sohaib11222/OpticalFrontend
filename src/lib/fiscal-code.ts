import type { Country, Municipality } from "../../../contracts/customers";

/** Locally validated personal Italian code, not government identity verification. */
export interface FiscalCodeDecode {
  fiscal_code: string;
  sex: "male" | "female";
  date_of_birth: string | null;
  date_candidates: string[];
  place_code: string;
  birth_municipality: Municipality | null;
  birth_country: Country | null;
}

// The health-card endpoint previously returned only fiscal_code. A mixed
// frontend/backend release must not be treated as a complete decoding result.
export function isFiscalCodeDecode(value: unknown): value is FiscalCodeDecode {
  if (!value || typeof value !== "object") return false;
  const decoded = value as Partial<FiscalCodeDecode>;
  const date = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  return typeof decoded.fiscal_code === "string" && /^[A-Z0-9]{16}$/.test(decoded.fiscal_code)
    && (decoded.sex === "male" || decoded.sex === "female")
    && typeof decoded.place_code === "string" && /^[A-Z]\d{3}$/.test(decoded.place_code)
    && Array.isArray(decoded.date_candidates) && decoded.date_candidates.length > 0 && decoded.date_candidates.every(date)
    && (decoded.date_of_birth === null || (date(decoded.date_of_birth) && decoded.date_candidates.includes(decoded.date_of_birth)))
    && (decoded.birth_municipality === null || (!!decoded.birth_municipality && Number.isInteger(decoded.birth_municipality.id)
      && decoded.birth_municipality.id > 0 && typeof decoded.birth_municipality.name === "string"))
    && (decoded.birth_country === null || (!!decoded.birth_country && typeof decoded.birth_country.code === "string" && typeof decoded.birth_country.name === "string"));
}
