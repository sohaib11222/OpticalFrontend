import { Link,useSearchParams } from "react-router-dom";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { documentsAccess } from "@/lib/documents-workspace-access";
import { AdministrationDocuments } from "@/pages/administration/AdministrationWindows";
import FileManager from "@/pages/apps/FileManager";
import "@/pages/administration/administration-documents-workspace.css";

export default function NavbarDocuments(){
 const {user}=useSession();const {t,language}=useTranslation();const l=(en:string,it:string)=>language==="it"?it:en;
 const [params]=useSearchParams();const a=documentsAccess(user?.permissions,user?.role);
 const view=params.get("view");
 if(view==="archive"||(!a.business&&view!=="business")){
  if(!a.archive)return <section className="crm-finance-desk"><h1>{l("File Archive","Archivio file")}</h1><p role="alert">{t("admin.noAccess")}</p>{a.business&&<Link to="/documents?view=business">{l("Business Documents","Documenti aziendali")}</Link>}</section>;
  return <><header className="crm-finance-desk adm-archive-switch"><h1>{l("Documents / File Archive","Documenti / Archivio file")}</h1>{a.business&&<Link className="fa-command" to="/documents?view=business">{l("Business Documents","Documenti aziendali")}</Link>}</header><FileManager/></>;
 }
 return <AdministrationDocuments navbar/>;
}
