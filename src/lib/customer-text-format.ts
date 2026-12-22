/** Sentence-case the first alphabetic character, retaining punctuation, spacing and accents. */
export function formatCustomerText(value: string): string {
  return value.toLocaleLowerCase("it-IT").replace(/\p{L}/u, letter => letter.toLocaleUpperCase("it-IT"));
}
export const formattedCustomerFields = ["first_name", "last_name", "street_address"] as const;
export type FormattedCustomerField = typeof formattedCustomerFields[number];
