import { useTranslation } from "@/i18n";

export default function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="crm-app-status border-t">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 px-2 text-xs text-muted-foreground">
        <a href="https://codervent.com/" rel="noopener noreferrer" className="hover:underline">
         <span>
            © {new Date().getFullYear()}{" "}
            <span className="font-medium text-foreground">Codervent</span>.{" "}
            {t("footer.rights")}
          </span>
        </a>
        <span>
          {t("footer.builtWith")} ❤️ {t("footer.by")}{" "}
          <span className="font-medium text-foreground"><a href="https://codervent.com/" rel="noopener noreferrer" className="hover:underline">Codervent</a></span>
        </span>
      </div>
    </footer>
  )
}