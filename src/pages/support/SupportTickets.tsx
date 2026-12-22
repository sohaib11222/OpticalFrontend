import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { SessionFileLink } from "@/components/SessionMedia";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { FolderOpen, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HomeSidebar } from "@/pages/dashboard/eCommerce/HomeSidebar";
import "./support-workbench.css";

type User = { id: number; name: string };
type FileInfo = { id: number; filename: string; title?: string; scan_status: string };
type Attachment = { id: number; message_id?: number | null; file?: FileInfo };
type Ticket = { id: number; public_id: string; subject: string; category: string; priority: string; status: string; description: string; version: number; updated_at: string; messages?: TicketMessage[]; attachments?: Attachment[] };
type TicketMessage = { id: number; body: string; created_at: string; sender?: User };
type Page<T> = { data: T[]; last_page: number };
type TicketNotice = { id: number; kind: string; read_at?: string | null; ticket?: Pick<Ticket, "id" | "subject" | "status" | "public_id"> };

const categories = ["general", "account", "technical", "billing", "integration", "data"] as const;
const priorities = ["low", "normal", "high", "urgent"] as const;
const statuses = ["open", "in_progress", "waiting_for_response", "resolved", "closed"] as const;
const accepted = ".png,.jpg,.jpeg,.pdf,.txt,.csv,.docx,.xlsx";
const copy = {
  title: ["Support tickets", "Richieste di assistenza"], newTicket: ["New ticket", "Nuova richiesta"],
  help: ["Ask the Vista Express 360 support team for help and track every reply.", "Chiedi aiuto all’assistenza Vista Express 360 e segui tutte le risposte."],
  allStatuses: ["All statuses", "Tutti gli stati"], allPriorities: ["All priorities", "Tutte le priorità"],
  subject: ["Subject", "Oggetto"], category: ["Category", "Categoria"], priority: ["Priority", "Priorità"],
  status: ["Status", "Stato"], updated: ["Last updated", "Ultimo aggiornamento"], ticket: ["Ticket", "Richiesta"],
  loading: ["Loading tickets…", "Caricamento delle richieste…"], loadingDetail: ["Loading ticket…", "Caricamento della richiesta…"],
  unread: ["Unread support updates", "Aggiornamenti di assistenza non letti"], refreshUpdates: ["Refresh updates", "Aggiorna notifiche"],
  openAction: ["Open", "Apri"], noResults: ["No support tickets match these filters.", "Nessuna richiesta corrisponde ai filtri."],
  noAccess: ["You do not have access to support tickets.", "Non hai accesso alle richieste di assistenza."],
  original: ["Original request", "Richiesta originale"], replies: ["Replies", "Risposte"], support: ["Support", "Assistenza"],
  attachments: ["Attachments", "Allegati"], chooseFiles: ["Choose attachments", "Scegli allegati"], reply: ["Reply to support", "Rispondi all’assistenza"],
  sendReply: ["Send reply", "Invia risposta"], sending: ["Sending…", "Invio…"], replySent: ["Reply sent to support.", "Risposta inviata all’assistenza."],
  closeTicket: ["Close ticket", "Chiudi richiesta"], reopenTicket: ["Reopen ticket", "Riapri richiesta"],
  ticketClosed: ["Ticket closed.", "Richiesta chiusa."], ticketReopened: ["Ticket reopened.", "Richiesta riaperta."],
  description: ["Description", "Descrizione"], createTicket: ["Create ticket", "Crea richiesta"], creating: ["Creating…", "Creazione…"],
  ticketCreated: ["Support ticket created.", "Richiesta di assistenza creata."],
  newHelp: ["Describe the issue clearly. The support team will receive it immediately.", "Descrivi chiaramente il problema. L’assistenza riceverà subito la richiesta."],
  uploading: ["Uploading…", "Caricamento…"], upload: ["Upload attachments", "Carica allegati"],
  uploaded: ["Attachments uploaded.", "Allegati caricati."], attachmentsFailed: ["Attachment upload failed.", "Caricamento degli allegati non riuscito."],
  partial: ["Ticket created, but not all attachments uploaded. Open the ticket to retry the missing files.", "Richiesta creata, ma alcuni allegati non sono stati caricati. Apri la richiesta per riprovare."],
  replyFailed: ["Unable to send your reply.", "Impossibile inviare la risposta."], updateFailed: ["Unable to update the ticket.", "Impossibile aggiornare la richiesta."],
  createFailed: ["Unable to create the ticket.", "Impossibile creare la richiesta."], noticeFailed: ["Unable to open the ticket notification.", "Impossibile aprire la notifica."],
  tableLabel: ["Support ticket list", "Elenco richieste di assistenza"],
  general: ["General", "Generale"], account: ["Account", "Account"], technical: ["Technical", "Tecnico"],
  billing: ["Billing", "Fatturazione"], integration: ["Integration", "Integrazione"], data: ["Data", "Dati"],
  low: ["Low", "Bassa"], normal: ["Normal", "Normale"], high: ["High", "Alta"], urgent: ["Urgent", "Urgente"],
  open: ["Open", "Aperta"], in_progress: ["In progress", "In lavorazione"], waiting_for_response: ["Waiting for response", "In attesa di risposta"],
  resolved: ["Resolved", "Risolta"], closed: ["Closed", "Chiusa"],
  clean: ["Clean", "Verificato"], pending: ["Pending", "In attesa"], rejected: ["Rejected", "Rifiutato"],
  infected: ["Blocked", "Bloccato"], failed: ["Scan failed", "Scansione non riuscita"],
} as const;
function useSupportText() {
  const { language, t, translateError } = useTranslation();
  const label = (key: string) => Object.prototype.hasOwnProperty.call(copy, key) ? copy[key as keyof typeof copy][language === "it" ? 1 : 0] : key.replace(/_/g, " ");
  const errorText = (error: unknown, fallback: string) => error instanceof Error ? translateError(error.message) : label(fallback);
  const date = (value: string) => new Date(value).toLocaleString(language === "it" ? "it-IT" : "en-GB", { dateStyle: "short", timeStyle: "short" });
  return { label, t, errorText, date };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="crm-support-field"><span>{label}</span>{children}</label>;
}
function Files({ label, onChange }: { label: string; onChange: (files: File[]) => void }) {
  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => onChange(Array.from(event.target.files ?? []));
  return <Field label={label}><input type="file" multiple accept={accepted} onChange={selectFiles} /></Field>;
}
async function uploadFile(ticketId: number, file: File) {
  const body = new FormData();
  body.set("file", file);
  body.set("title", file.name);
  body.set("upload_key", crypto.randomUUID());
  await api.request(`/support/tickets/${ticketId}/attachments`, { method: "POST", body });
}
function Sheet({ title, description, busy, onClose, children }: { title: string; description: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent className="crm-support-dialog">
      <DialogHeader className="crm-support-dialog-header">
        <DialogTitle className="crm-home-band">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="crm-support-dialog-body">{children}</div>
    </DialogContent>
  </Dialog>;
}
function Detail({ ticketId, onClose, onChanged }: { ticketId: number; onClose: () => void; onChanged: () => void }) {
  const { user } = useSession();
  const { label, date, errorText } = useSupportText();
  const { data, error, loading, reload } = useApiResource<{ data: Ticket }>(`/support/tickets/${ticketId}`);
  // A completed local mutation owns a newer authoritative version than an in-flight GET.
  // Merge only server-returned fields until the detail response catches up.
  type TicketRevision = Pick<Ticket, "id" | "version" | "status" | "updated_at">;
  const mutationRevision = useRef<TicketRevision | null>(null);
  const [revision, setRevision] = useState<TicketRevision | null>(null);
  const [actionError, setActionError] = useState("");
  const applyRevision = ({ id, version, status, updated_at }: TicketRevision) => {
    const next = { id, version, status, updated_at };
    mutationRevision.current = next;
    setRevision(next);
  };
  const loadedTicket = data?.data;
  const ticket = loadedTicket && revision && loadedTicket.id === revision.id && revision.version > loadedTicket.version
    ? { ...loadedTicket, ...revision } : loadedTicket;
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"reply" | "upload" | "status" | null>(null);
  const [fileInput, setFileInput] = useState(0);
  useEffect(() => {
    const timer = setInterval(reload, 15000);
    return () => clearInterval(timer);
  }, [reload]);
  const refresh = () => { reload(); onChanged(); };
  const sendReply = async () => {
    if (!reply.trim() || busy) return;
    setBusy("reply"); setActionError("");
    try {
      const { data: updated } = await api.request<{ data: TicketRevision }>(`/support/tickets/${ticketId}/messages`, { method: "POST", body: JSON.stringify({ body: reply }) });
      applyRevision(updated);
      setReply(""); toast.success(label("replySent")); refresh();
    } catch (error) { setActionError(errorText(error, "replyFailed")); }
    finally { setBusy(null); }
  };
  const changeStatus = async (status: "open" | "closed") => {
    if (!ticket || busy) return;
    setBusy("status"); setActionError("");
    try {
      const returned = mutationRevision.current;
      const version = returned?.id === ticket.id ? Math.max(returned.version, ticket.version) : ticket.version;
      const { data: updated } = await api.request<{ data: TicketRevision }>(`/support/tickets/${ticket.id}/status`, { method: "PATCH", body: JSON.stringify({ status, version }) });
      applyRevision(updated);
      toast.success(label(status === "closed" ? "ticketClosed" : "ticketReopened")); refresh();
    } catch (error) { setActionError(errorText(error, "updateFailed")); refresh(); }
    finally { setBusy(null); }
  };
  const upload = async () => {
    if (!files.length || busy) return;
    setBusy("upload");
    let uploaded = 0;
    try {
      for (const file of files) { await uploadFile(ticketId, file); uploaded++; }
      toast.success(label("uploaded"));
    } catch (error) { toast.error(errorText(error, "attachmentsFailed")); }
    finally {
      if (uploaded > 0) {
        setFiles(files.slice(uploaded)); setFileInput((key) => key + 1); refresh();
      }
      setBusy(null);
    }
  };
  return <Sheet title={ticket ? `${ticket.public_id} · ${ticket.subject}` : label("ticket")}
    description={ticket ? [ticket.category, ticket.priority, ticket.status].map(label).join(" · ") : label("loadingDetail")}
    onClose={onClose} busy={!!busy}>
    {!ticket && loading && <CrmLoading label={label("loadingDetail")} />}
    {error && <p role="alert">{errorText(new Error(error), "loadingDetail")}</p>}
    {actionError && <p role="alert">{actionError}</p>}
    {ticket && <>
      <section className="crm-support-panel">
        <h3 className="crm-home-band">{label("original")}</h3>
        <p className="crm-support-copy">{ticket.description}</p>
      </section>
      {!!ticket.messages?.length && <section className="crm-support-panel">
        <h3 className="crm-home-band">{label("replies")}</h3>
        {ticket.messages.map((message) => <article className="crm-support-message" data-own={message.sender?.id === user?.id} key={message.id}>
          <header><strong>{message.sender?.name || label("support")}</strong> <time dateTime={message.created_at}>{date(message.created_at)}</time></header>
          <p className="crm-support-copy">{message.body}</p>
        </article>)}
      </section>}
      {!!ticket.attachments?.some((attachment) => attachment.file) && <section className="crm-support-panel">
        <h3 className="crm-home-band">{label("attachments")}</h3>
        <div className="crm-support-buttons">
          {ticket.attachments.map(({ id, file }) => file && (
            file.scan_status === "clean" ? <SessionFileLink fileName={file.filename} className="crm-support-button" key={id} href={`/api/v1/support/tickets/${ticket.id}/attachments/${id}`}>{file.title || file.filename} · {label("clean")}</SessionFileLink>
              : <span key={id} className="crm-support-file-state">{file.title || file.filename} · {label(file.scan_status)}</span>
          ))}
        </div>
      </section>}
      {ticket.status !== "closed" ? <>
        <Field label={label("reply")}><textarea rows={3} value={reply} maxLength={8000} onChange={(event) => setReply(event.target.value)} disabled={!!busy} /></Field>
        <Files key={fileInput} label={label("chooseFiles")} onChange={setFiles} />
        {!!files.length && <p className="crm-support-file-list">{files.map((file) => file.name).join(", ")}</p>}
        <div className="crm-support-buttons">
          <button type="button" className="crm-support-button primary" disabled={!!busy || !reply.trim()} onClick={() => void sendReply()}>{label(busy === "reply" ? "sending" : "sendReply")}</button>
          <button type="button" className="crm-support-button" disabled={!!busy || !files.length} onClick={() => void upload()}>{label(busy === "upload" ? "uploading" : "upload")}</button>
          <button type="button" className="crm-support-button" disabled={!!busy} onClick={() => void changeStatus("closed")}>{label("closeTicket")}</button>
        </div>
      </> : <div className="crm-support-buttons"><button type="button" className="crm-support-button primary" disabled={!!busy} onClick={() => void changeStatus("open")}>{label("reopenTicket")}</button></div>}
    </>}
  </Sheet>;
}
function NewTicket({ onClose, onCreated }: { onClose: () => void; onCreated: (ticket: Ticket) => void }) {
  const { label, t, errorText } = useSupportText();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<string>("general");
  const [priority, setPriority] = useState<string>("normal");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const canSubmit = subject.trim().length >= 3 && description.trim().length >= 10 && !busy;
  const create = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const result = await api.request<{ data: Ticket }>("/support/tickets", {
        method: "POST", body: JSON.stringify({ subject, category, priority, description }),
      });
      try {
        for (const file of files) await uploadFile(result.data.id, file);
        toast.success(label("ticketCreated"));
      } catch {
        // The ticket already exists. Do not leave its create form open for a duplicate retry.
        toast.error(label("partial"));
      }
      onCreated(result.data);
    } catch (error) { toast.error(errorText(error, "createFailed")); }
    finally { setBusy(false); }
  };
  return <Sheet title={label("newTicket")} description={label("newHelp")} busy={busy} onClose={onClose}>
    <form className="crm-support-form" onSubmit={(event) => { event.preventDefault(); void create(); }}>
      <Field label={label("subject")}><input required value={subject} maxLength={180} disabled={busy} onChange={(event) => setSubject(event.target.value)} /></Field>
      <div className="crm-support-two">
        <Field label={label("category")}><select value={category} disabled={busy} onChange={(event) => setCategory(event.target.value)}>{categories.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></Field>
        <Field label={label("priority")}><select value={priority} disabled={busy} onChange={(event) => setPriority(event.target.value)}>{priorities.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></Field>
      </div>
      <Field label={label("description")}><textarea required rows={5} value={description} maxLength={8000} disabled={busy} onChange={(event) => setDescription(event.target.value)} /></Field>
      <Files label={label("attachments")} onChange={setFiles} />
      <div className="crm-support-buttons">
        <button type="submit" className="crm-support-button primary" disabled={!canSubmit}>{label(busy ? "creating" : "createTicket")}</button>
        <button type="button" className="crm-support-button" disabled={busy} onClick={onClose}>{t("common.cancel")}</button>
      </div>
    </form>
  </Sheet>;
}

export default function SupportTickets() {
  const { user } = useSession();
  const { label, t, date, errorText } = useSupportText();
  const canCreate = !!user?.permissions.includes("support.create");
  const canRead = !!user?.permissions.includes("support.read");
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const ticketFromUrl = Number(searchParams.get("ticket"));
  const activeTicket = Number.isSafeInteger(ticketFromUrl) && ticketFromUrl > 0 ? ticketFromUrl : opened;
  const params = useMemo(() => new URLSearchParams({ ...(status ? { status } : {}), ...(priority ? { priority } : {}) }).toString(), [status, priority]);
  const { data, error, loading, reload } = useApiResource<Page<Ticket>>(canRead ? `/support/tickets?${params}` : null);
  const { data: notices, reload: reloadNotices } = useApiResource<{ data: TicketNotice[]; unread: number }>(canRead ? "/support/notifications" : null);
  const rows = data?.data ?? [];
  const selected = rows.find(({ id }) => id === selection) ?? rows[0];
  const refresh = () => { reload(); reloadNotices(); };
  useEffect(() => {
    if (!canRead) return;
    const timer = setInterval(() => { reload(); reloadNotices(); }, 20000);
    return () => clearInterval(timer);
  }, [canRead, reload, reloadNotices]);
  const closeTicket = () => {
    setOpened(null);
    if (!searchParams.has("ticket")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("ticket");
    setSearchParams(next, { replace: true });
  };
  const openTicket = (id: number) => { setSelection(id); setOpened(id); };
  const openNotice = async (notice: TicketNotice) => {
    try {
      if (!notice.read_at) await api.request(`/support/notifications/${notice.id}/read`, { method: "POST" });
      if (notice.ticket) openTicket(notice.ticket.id);
      reloadNotices();
    } catch (error) { toast.error(errorText(error, "noticeFailed")); }
  };
  return <div className="crm-home crm-support-workspace">
    <div className="crm-home-workbench">
      <HomeSidebar current="/support" refresh={refresh} busy={!canRead || (loading && !data)} />
      <section className="crm-home-center">
        <h1 className="crm-home-band">{t("nav.home")} / {label("title")}</h1>
        <div className="crm-home-content crm-support-main">
          {!canRead ? <p>{label("noAccess")}</p> : <>
            <p className="crm-support-hint">{label("help")}</p>
            {!!notices?.unread && <section className="crm-support-notices" aria-label={label("unread")}>
              <strong>{label("unread")}: {notices.unread}</strong>
              <div className="crm-support-buttons">
                {notices.data.filter((notice) => !notice.read_at).slice(0, 5).map((notice) => <button type="button" className="crm-support-button" key={notice.id} onClick={() => void openNotice(notice)}>{notice.ticket?.public_id || label("ticket")} · {notice.ticket?.subject || label(notice.kind)}</button>)}
                <button type="button" className="crm-support-button" onClick={reloadNotices}>{label("refreshUpdates")}</button>
              </div>
            </section>}
            <div className="crm-support-two">
              <Field label={label("status")}><select value={status} onChange={(event) => { setSelection(null); setStatus(event.target.value); }}>
                <option value="">{label("allStatuses")}</option>{statuses.map((value) => <option value={value} key={value}>{label(value)}</option>)}
              </select></Field>
              <Field label={label("priority")}><select value={priority} onChange={(event) => { setSelection(null); setPriority(event.target.value); }}>
                <option value="">{label("allPriorities")}</option>{priorities.map((value) => <option value={value} key={value}>{label(value)}</option>)}
              </select></Field>
            </div>
            {error && <p role="alert">{errorText(new Error(error), "loading")}</p>}
            <div className="crm-loading-slot">{loading && <CrmLoading label={label("loading")} />}</div>
            <div className="crm-support-table-scroll">
              <table aria-label={label("tableLabel")} aria-busy={loading}>
                <colgroup><col style={{ width: "29%" }} /><col style={{ width: "13%" }} /><col style={{ width: "12%" }} /><col style={{ width: "19%" }} /><col style={{ width: "17%" }} /><col style={{ width: "10%" }} /></colgroup>
                <thead><tr>{["ticket", "category", "priority", "status", "updated"].map((key) => <th scope="col" key={key}>{label(key)}</th>)}<th scope="col">{t("desktop.actions")}</th></tr></thead>
                <tbody>
                  {loading && !rows.length && <CrmLoadingRows columns={6} rows={6} />}
                  {rows.map((ticket) => <tr key={ticket.id} className={ticket.id === selected?.id ? "is-selected" : undefined}>
                    <td><button className="crm-support-select" aria-pressed={selected?.id === ticket.id} type="button" onClick={() => setSelection(ticket.id)}>{ticket.public_id} · {ticket.subject}</button></td>
                    <td>{label(ticket.category)}</td><td>{label(ticket.priority)}</td><td>{label(ticket.status)}</td>
                    <td><time dateTime={ticket.updated_at}>{date(ticket.updated_at)}</time></td>
                    <td><button type="button" className="crm-support-button" aria-label={`${label("openAction")} ${ticket.public_id}`} onClick={() => openTicket(ticket.id)}>{label("openAction")}</button></td>
                  </tr>)}
                  {!loading && !error && !rows.length && <tr><td colSpan={6}>{label("noResults")}</td></tr>}
                  {(!loading || rows.length > 0) && Array.from({ length: Math.max(0, 6 - rows.length - ((!loading && !error && !rows.length) ? 1 : 0)) }, (_, row) =>
                    <tr key={`blank-${row}`} aria-hidden="true">{Array.from({ length: 6 }, (_, cell) => <td key={cell}>&nbsp;</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </>}
        </div>
      </section>
      <aside className="crm-home-actions" aria-label={t("desktop.actions")}>
        <h2 className="crm-home-band">{t("desktop.actions")}</h2>
        {canRead && canCreate && <button type="button" onClick={() => setCreating(true)}><Plus aria-hidden="true" />{label("newTicket")}</button>}
        {canRead && <>
          <button type="button" onClick={refresh}><RefreshCw aria-hidden="true" />{t("common.refresh")}</button>
          <button type="button" disabled={!selected} onClick={() => selected && openTicket(selected.id)}><FolderOpen aria-hidden="true" />{label("openAction")}</button>
        </>}
      </aside>
    </div>
    {canRead && canCreate && creating && <NewTicket onClose={() => setCreating(false)} onCreated={(ticket) => { setCreating(false); refresh(); openTicket(ticket.id); }} />}
    {canRead && activeTicket && <Detail key={activeTicket} ticketId={activeTicket} onClose={closeTicket} onChanged={refresh} />}
  </div>;
}
