import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import ShadcnFullCalendar from "@/components/calendar/shadcn-full-calendar";
export default function CalendarPage() {
  return <ShadcnFullCalendar standalone exportAction={<OperationsWorkspace module="output-agenda" compact />} />;
}
