import { CrmLoading } from "@/components/ui/crm-loading";
import { useParams } from "react-router-dom";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import type { Product } from "../../../../contracts/commerce";
import VistaPublish from "./VistaPublish";
import { VistaPublishDesk } from "./VistaPublishDesk";
export default function VistaPublishPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const q = useApiResource<{ data: Product }>("/products/" + id);
  if (q.data) return <VistaPublish key={id} editor product={q.data.data} refresh={q.reload} resourceError={q.error} resourceBusy={q.loading} />;
  return <VistaPublishDesk productId={id} refresh={q.reload} busy={q.loading}>
    {q.error && <p role="alert">{q.error}</p>}
    {q.loading && <CrmLoading label={t("common.loading")} />}
  </VistaPublishDesk>;
}
