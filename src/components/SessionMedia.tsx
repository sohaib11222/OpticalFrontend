import { useEffect, useState, type ComponentPropsWithRef, type ImgHTMLAttributes } from "react";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../contracts/session";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const imageTypes = ["image/png", "image/jpeg", "image/webp"];
const pdfType = "application/pdf";
const previewTypes = [...imageTypes, pdfType];
const pathFor = (url: string) => url.startsWith("/api/v1/") ? url.slice(7) : "";

export function SessionImage({ src, alt, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const { user } = useSession();
  const contextual = !!user?.operator_context;
  const [asset, setAsset] = useState<{ original: string; url: string }>();
  useEffect(() => {
    const path = src ? pathFor(src) : "";
    if (!contextual || !path || !src) return;
    let cancelled = false;
    let url: string | undefined;
    api.download(path).then(res => res.blob()).then(blob => {
      if (cancelled || !imageTypes.includes(blob.type)) return;
      url = URL.createObjectURL(blob);
      setAsset({ original: src, url });
    }).catch(() => undefined);
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [src, contextual]);
  return <img {...props} alt={alt} src={contextual && src && pathFor(src) ? asset?.original === src ? asset?.url : undefined : src} />;
}

type DocumentAction = ComponentPropsWithRef<"a"> & { fileName: string; preview?: boolean; href: string };
export function SessionFileLink({ fileName, preview, href, onClick, children, ...props }: DocumentAction) {
  const { user } = useSession();
  const { t, translateError } = useTranslation();
  const [asset, setAsset] = useState<{ url: string; type: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const contextual = !!user?.operator_context;
  useEffect(() => () => { if (asset) URL.revokeObjectURL(asset.url); }, [asset]);
  if (!contextual) return <a {...props} href={href} onClick={onClick}>{children}</a>;
  const action = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const path = pathFor(href);
      if (!path) throw new Error("Invalid file path");
      const blob = await (await api.download(path)).blob();
      if (preview && !previewTypes.includes(blob.type)) throw new Error("Unsupported preview type");
      // Edge blocks the native PDF renderer in sandboxed frames. Only open a
      // scanner-approved response with the exact PDF MIME and PDF signature.
      if (preview && blob.type === pdfType && !(await blob.slice(0, 5).text()).startsWith("%PDF-"))
        throw new Error("Invalid PDF preview");
      const url = URL.createObjectURL(blob);
      if (preview) setAsset({ url, type: blob.type });
      else {
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName.replace(/[\\/]/g, "_") || "document";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch (e) { setError(e instanceof ApiError ? translateError(e.message) : t("common.requestFailed")); }
    finally { setBusy(false); }
  };
  return <>
    <a {...props} href="#" target={undefined} aria-disabled={busy || undefined} onClick={e => {
      e.preventDefault(); onClick?.(e); if (!busy) void action();
    }}>{children}</a>
    {error && <span role="alert" className="text-destructive">{error}</span>}
    {preview && <Dialog open={!!asset} onOpenChange={open => { if (!open) setAsset(undefined); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("documents.preview")}</DialogTitle><DialogDescription>{fileName}</DialogDescription></DialogHeader>
        <DialogBody>{asset && (asset.type.startsWith("image/") ?
          <img className="max-h-[70vh] mx-auto" src={asset.url} alt={fileName} /> :
          <><iframe className="w-full h-[65vh]" src={asset.url} title={fileName} />
            <a className="underline" href={asset.url} download={fileName}>{t("documents.download")}</a></>)}</DialogBody>
      </DialogContent>
    </Dialog>}
  </>;
}
