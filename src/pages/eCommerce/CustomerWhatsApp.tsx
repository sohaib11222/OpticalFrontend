import { useTranslation } from "@/i18n";
import { customerCellularE164 } from "@/lib/customer-cellular";
import { Button } from "@/components/ui/button";
import type { Customer } from "../../../../contracts/customers";
import { whatsappWebUrl } from "../../../../contracts/operations/shared";

function chatUrl(customer: Customer, shopCountry: string | null | undefined, clickToChat: boolean) {
  const recipient = customerCellularE164(customer, shopCountry);
  if (!recipient) return null;
  const greeting = `Hello ${customer.first_name} ${customer.last_name},`;
  if (!clickToChat) return whatsappWebUrl(recipient, greeting);
  const url = new URL("https://wa.me/" + recipient.slice(1));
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
  const { t } = useTranslation();
  const href = chatUrl(customer, shopCountry, clickToChat);
  if (!href) {
    const reason = t("desktop.whatsappCellularRequired");
    return <Button type="button" variant="outline" size={size} title={reason} aria-description={reason} disabled>{label}</Button>;
  }
  return (
    <Button variant="outline" size={size} asChild>
      <a data-optical-whatsapp-chat={clickToChat ? undefined : true} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
    </Button>
  );
}
