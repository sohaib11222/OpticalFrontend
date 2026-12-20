import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import DocumentsPanel from "@/pages/documents/DocumentsPanel";
export default function FileManager() {
  return <DocumentsPanel standalone output={<OperationsWorkspace module="output-files" compact />} />;
}
