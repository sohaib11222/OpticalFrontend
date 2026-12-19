import { isSupportedCountry, parsePhoneNumber } from "react-phone-number-input";
import type { Country } from "react-phone-number-input";
import { Button } from "@/components/ui/button";
import type { Customer } from "../../../../contracts/customers";
import { whatsappWebUrl } from "../../../../contracts/operations/shared";

function chatUrl(customer: Customer, shopCountry: string | null | undefined, clickToChat: boolean) {
  const saved = customer.phone?.trim();
  if (!saved || !/^\+?[0-9().\s-]+$/.test(saved)) return null;
  const digits = saved.replace(/\D/g, "");
  const international = saved.startsWith("+") || digits.startsWith("00");
  // A saved international prefix wins. Use the contact country for national
  // numbers, then the shop country or the CRM's existing Italy default.
  const country = [customer.residence_country_code, shopCountry, "IT"]
    .map((value) => value?.trim().toUpperCase() as Country | undefined)
    .find((value): value is Country => !!value && isSupportedCountry(value));
  const national = international ? undefined : parsePhoneNumber(digits, country);
  const phone = national?.isPossible()
    ? national
    : parsePhoneNumber("+" + (saved.startsWith("+") ? digits : digits.replace(/^00/, "")));
  if (!phone?.isPossible()) return null;
  const greeting = `Hello ${customer.first_name} ${customer.last_name},`;
  if (!clickToChat) return whatsappWebUrl(phone.number, greeting);
  const url = new URL("https://wa.me/" + phone.number.slice(1));
  url.searchParams.set("text", greeting);
  return url.toString();
}

export default function CustomerWhatsApp({ customer, shopCountry, label, size, clickToChat = false }: {
  customer: Customer;
  shopCountry?: string | null;
  label: string;
  size?: "sm";
  clickToChat?: boolean;
}) {
  const href = chatUrl(customer, shopCountry, clickToChat);
  if (!href) return <Button variant="outline" size={size} disabled>{label}</Button>;
  return (
    <Button variant="outline" size={size} asChild>
      <a data-optical-whatsapp-chat={clickToChat ? undefined : true} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
    </Button>
  );
}
