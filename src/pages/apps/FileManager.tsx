import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import { useTranslation } from "@/i18n";
import DocumentsPanel from "@/pages/documents/DocumentsPanel";
export default function FileManager() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("nav.documents")}</h1>
        <OperationsWorkspace module="output-files" compact />
      </div>
      <DocumentsPanel />
    </div>
  );
}
