import { useEffect, useRef, useState } from "react";
import { api } from "@/auth/session";
import { SessionFileLink } from "@/components/SessionMedia";
import { useTranslation } from "@/i18n";

export type ReceiptFile = { id: number; filename: string; mime: string; scan_status: string; archived_at?: string | null };

export function ReceiveDocument({ order, busy, canRetry, file, setFile }: {
  order: string; busy: boolean; canRetry: boolean; file: ReceiptFile | null; setFile: (value: ReceiptFile | null) => void;
}) {
  const { language, t, translateError } = useTranslation();
  const l = (en: string, it: string) => language === "it" ? it : en;
  const [selected, setSelected] = useState<File | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const uploadKey = useRef("");
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!file || file.scan_status !== "pending") return;
    let ignore = false;
    const timer = window.setTimeout(() => {
      api.request<{data: ReceiptFile}>("/documents/" + file.id).then(response => {
        if (!ignore) setFile(response.data);
      }).catch(e => { if (!ignore) setError(e instanceof Error ? translateError(e.message) : t("common.requestFailed")); });
    }, 2500);
    return () => { ignore = true; window.clearTimeout(timer); };
  }, [file, setFile, t, translateError]);
  async function upload() {
    if (!selected || lock.current || busy) return;
    if (selected.size > 10 * 1024 * 1024) { setError(t("documents.fileTooLarge")); return; }
    const payload = new FormData();
    payload.set("file", selected);
    payload.set("title", l("Supplier document", "Documento fornitore") + " — " + order);
    payload.set("category", "supplier_receipt");
    payload.set("upload_key", uploadKey.current);
    lock.current = true; setWorking(true); setError("");
    try {
      const response = await api.request<{ data: ReceiptFile }>("/documents", { method: "POST", body: payload });
      if (mounted.current) setFile(response.data);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? translateError(e.message) : t("common.requestFailed")); }
    finally { lock.current = false; if (mounted.current) setWorking(false); }
  }
  async function refresh(retry = false) {
    if (!file || busy || lock.current) return;
    lock.current = true; setWorking(true); setError("");
    try {
      const url = "/documents/" + file.id;
      const result = retry ? await api.post<{data: ReceiptFile}>(url + "/rescan", {}) : await api.request<{data: ReceiptFile}>(url);
      if (mounted.current) setFile(result.data);
    } catch (e) { if (mounted.current) setError(e instanceof Error ? translateError(e.message) : t("common.requestFailed")); }
    finally { lock.current = false; if (mounted.current) setWorking(false); }
  }
  return <div className="po-receiving-document">
    <p>{l("Upload an invoice or delivery note, then manually match its lines to this order. The document does not update stock or verify an invoice.", "Carica una fattura o un documento di trasporto e abbina manualmente le righe all’ordine. Il documento non aggiorna le scorte né verifica la fattura.")}</p>
    {file ? <div className="po-buttons">
      <p role="status">{file.filename} · {t("status." + file.scan_status)}</p>
      {file.scan_status === "clean" && !file.archived_at && <SessionFileLink href={"/api/v1/documents/" + file.id + "/preview"} fileName={file.filename} target="_blank" rel="noopener noreferrer" preview>{t("documents.preview")}</SessionFileLink>}
      {file.scan_status === "pending" && <button type="button" disabled={working || busy} onClick={() => void refresh()}>{t("common.refresh")}</button>}
      {file.scan_status === "failed" && canRetry && <button type="button" disabled={working || busy} onClick={() => void refresh(true)}>{l("Retry safety scan", "Ripeti scansione di sicurezza")}</button>}
      <button type="button" disabled={working || busy} onClick={() => { setFile(null); setSelected(null); setError(""); }}>{l("Remove document from draft", "Rimuovi documento dalla bozza")}</button>
    </div> : <div className="po-buttons">
      <label>{l("Choose supplier document", "Scegli documento fornitore")} <input type="file" accept=".pdf,.png,.jpg,.jpeg" disabled={working || busy} onChange={event => { setSelected(event.target.files?.[0] ?? null); uploadKey.current = crypto.randomUUID(); setError(""); }} /></label>
      <button type="button" disabled={!selected || working || busy} onClick={() => void upload()}>{l("Upload for safety scan", "Carica per la scansione di sicurezza")}</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

