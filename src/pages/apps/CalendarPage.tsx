import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import ShadcnFullCalendar from "@/components/calendar/shadcn-full-calendar";
import type { Customer } from "../../../../contracts/customers";
export default function CalendarPage({ customer, onReminders }: {
  customer?: Pick<Customer, "id" | "first_name" | "last_name">;
  onReminders?: () => void;
} = {}) {
  return <ShadcnFullCalendar customer={customer} onReminders={onReminders}
    exportAction={<OperationsWorkspace module="output-agenda" customerId={customer?.id} compact />} />;
}
