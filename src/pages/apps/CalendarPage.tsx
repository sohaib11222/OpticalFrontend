import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import { useTranslation } from "@/i18n";
import ShadcnFullCalendar from "@/components/calendar/shadcn-full-calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
export default function CalendarPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("nav.agenda")}</h1>
          <p className="text-muted-foreground">{t("agenda.calendar.pageHint")}</p>
        </div>
        <OperationsWorkspace module="output-agenda" compact />
      </div>
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/20 py-4">
          <CardTitle className="text-base">{t("agenda.calendar.workspaceTitle")}</CardTitle>
          <CardDescription>{t("agenda.calendar.workspaceDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 full-calendar-container">
          <ShadcnFullCalendar />
        </CardContent>
      </Card>
    </div>
  );
}
