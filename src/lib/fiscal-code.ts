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
