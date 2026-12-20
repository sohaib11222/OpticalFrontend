import { Link, useSearchParams } from "react-router-dom";
import CustomerPicker from "@/components/customer-picker";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it";
import enGbLocale from "@fullcalendar/core/locales/en-gb";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, useSession } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { wallTime } from "../../../../contracts/timezone";
import type { Appointment } from "../../../../contracts/agenda";
import { EventDialog } from "./event-dialog";
import "@/pages/dashboard/eCommerce/home-overview.css";
import "./calendar-workbench.css";

const colors = {
  scheduled: "#3b82f6",
  completed: "#15803d",
  cancelled: "#64748b",
  no_show: "#be123c",
};
const views = [
  ["dayGridMonth", "agenda.view.month"],
  ["timeGridWeek", "agenda.view.week"],
  ["timeGridDay", "agenda.view.day"],
] as const;
type View = typeof views[number][0];
export default function ShadcnFullCalendar({
  customerId,
  standalone = false,
  exportAction,
}: {
  customerId?: number;
  standalone?: boolean;
  exportAction?: ReactNode;
}) {
  const { user } = useSession();
  const { t, translateError, language } = useTranslation();
  const calendarLocale =
    language === "it" ? itLocale : enGbLocale;
  const [params] = useSearchParams();
  const linkedAppointment = params.get("appointment_id");
  const zone = user?.shop?.timezone || "UTC";
  const today = wallTime(new Date().toISOString(), zone).slice(0, 10);
  const calendarRef = useRef<FullCalendar>(null);
  const [view, setView] = useState<View>(standalone ? "timeGridWeek" : "dayGridMonth");
  const [title, setTitle] = useState("");
  const [range, setRange] = useState({
    from: today.slice(0, 8) + "01",
    to:
      new Date(Date.parse(today.slice(0, 8) + "01T00:00:00Z") + 32 * 86400000)
        .toISOString()
        .slice(0, 8) + "01",
  });
  const [status, setStatus] = useState("");
  const [customerFilter, setCustomerFilter] = useState<number | null>(
    customerId || null,
  );
  const [editor, setEditor] = useState<{
    date: string;
    event?: Appointment;
    outcome?: "cancelled";
  } | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const records = useApiResource<{ data: Appointment[]; timezone: string }>(
    "/appointments?" +
      new URLSearchParams({
        ...range,
        status,
        customer_id: customerFilter ? String(customerFilter) : "",
      }),
  );
  useEffect(() => {
    if (
      customerId ||
      !linkedAppointment ||
      !/^[1-9][0-9]*$/.test(linkedAppointment)
    )
      return;
    const controller = new AbortController();
    void api
      .request<{ data: Appointment }>("/appointments/" + linkedAppointment, {
        signal: controller.signal,
      })
      .then((r) => {
        if (controller.signal.aborted) return;
        const localDate = wallTime(r.data.starts_at, zone).slice(0, 10);
        calendarRef.current?.getApi().gotoDate(localDate);
        setSelection(r.data.id);
        setEditor({ date: localDate, event: r.data });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? translateError(e.message)
              : t("agenda.appointment.unavailable"),
          );
      });
    return () => controller.abort();
  }, [linkedAppointment, customerId, zone, t, translateError]);
  const canWrite = user?.permissions.includes("agenda.write");
  const changeView = (next: View) => {
    calendarRef.current?.getApi().changeView(next);
    setView(next);
  };
  const open = async (id: number, outcome?: "cancelled") => {
    setBusy(true);
    setError("");
    try {
      const r = await api.request<{ data: Appointment }>("/appointments/" + id);
      setSelection(r.data.id);
      setEditor({ date: today, event: r.data, outcome });
    } catch (e) {
      setError(
        e instanceof Error
          ? translateError(e.message)
          : t("agenda.appointment.unavailable"),
      );
    } finally {
      setBusy(false);
    }
  };
  const label = (english: string, italian: string) => language === "it" ? italian : english;
  const selected = records.data?.data.find((record) => record.id === selection);
  const viewLabel = t(views.find(([id]) => id === view)![1]);
  const canCreate = !!canWrite && !!user?.permissions.includes("agenda.create");
  const canEdit = !!canWrite && !!user?.permissions.includes("agenda.edit");
  const canCancel = canEdit && !!user?.permissions.includes("agenda.archive");
  const startNew = () => setEditor({ date: calendarRef.current?.getApi().getDate().toISOString().slice(0, 10) ?? today });
  const grid = (
        <FullCalendar
          ref={calendarRef}
        locale={calendarLocale}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView={standalone ? "timeGridWeek" : "dayGridMonth"}
        initialDate={today}
        headerToolbar={false}
        height={standalone ? "100%" : "auto"}
        {...(standalone ? {
          scrollTime: "08:00:00",
          scrollTimeReset: false,
          nowIndicator: true,
          slotMinTime: "00:00:00",
          slotMaxTime: "24:00:00",
          slotLabelInterval: "01:00:00",
          slotLabelFormat: { hour: "2-digit" as const, minute: "2-digit" as const, hour12: false },
          eventTimeFormat: { hour: "2-digit" as const, minute: "2-digit" as const, hour12: false },
          dayHeaderFormat: { weekday: "short" as const, day: "numeric" as const },
          allDaySlot: false,
          slotEventOverlap: false,
          eventInteractive: true,
        } : {})}
        timeZone="UTC"
        events={(records.data?.data || []).map((a) => ({
          id: String(a.id),
          title:
            a.title +
            (a.customer
              ? " · " + a.customer.first_name + " " + a.customer.last_name
              : ""),
          start: wallTime(a.starts_at, zone) + ":00Z",
          end: wallTime(a.ends_at, zone) + ":00Z",
          backgroundColor: standalone ? undefined : colors[a.status],
          borderColor: standalone ? undefined : colors[a.status],
          classNames: standalone ? [`crm-agenda-event-${a.status}`, ...(selection === a.id ? ["crm-agenda-event-selected"] : [])] : [],
          extendedProps: { customer: a.customer ? `${a.customer.first_name} ${a.customer.last_name}` : "", status: a.status, title: a.title },
        }))}
        eventContent={standalone ? (info) => {
          const meta = info.event.extendedProps;
          return <div className="crm-agenda-entry">
            <div className="fc-event-title"><strong>{info.timeText && info.timeText + " "}{String(meta.title)}</strong></div>
            <div className="crm-agenda-event-meta">{[meta.customer, t("status." + meta.status)].filter(Boolean).join(" · ")}</div>
          </div>;
        } : undefined}
        editable={false}
        datesSet={(arg) => {
          setTitle(arg.view.title);
          const next = {
            from: arg.startStr.slice(0, 10),
            to: arg.endStr.slice(0, 10),
          };
          setRange((old) =>
            old.from === next.from && old.to === next.to ? old : next,
          );
        }}
        dateClick={(info) => {
          if (canWrite) setEditor({ date: info.dateStr });
        }}
          eventClick={(info) => {
            if (!busy) void open(Number(info.event.id));
          }}
        />
  );
  const dialog = editor && (
        <EventDialog
          key={editor.event?.id || "new"}
          event={editor.event}
          date={editor.date}
          zone={zone}
          customerId={customerFilter || undefined}
          compact={standalone}
          initialOutcome={editor.outcome}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            records.reload();
          }}
        />
  );

  if (standalone) {
    const selectedMeta = selected && [
      selected.customer && `${selected.customer.first_name} ${selected.customer.last_name}`,
      wallTime(selected.starts_at, zone).replace("T", " "),
      selected.title,
      t("status." + selected.status),
    ].filter(Boolean).join(" · ");
    return <div className="crm-home crm-agenda-workspace">
      <div className="crm-home-workbench">
        <aside className="crm-home-side">
          <h2 className="crm-home-band">{t("nav.agenda")}</h2>
          <nav className="crm-home-side-links crm-agenda-views" aria-label={label("Calendar views", "Viste agenda")}>
            {[views[1], views[0], views[2]].map(([id, key]) =>
              <button type="button" key={id} aria-pressed={view === id} onClick={() => changeView(id)}>{t(key)}</button>)}
            {user?.permissions.includes("reminders.read") && <Link to="/reminders">{t("ops.reminders")}</Link>}
          </nav>
          <section className="crm-home-side-box">
            <h2 className="crm-home-band">{t("home.context")}</h2>
            <p>{user?.shop?.name ?? t("common.dash")}</p>
            <p>{t(language === "it" ? "home.italian" : "home.english")}</p>
            <p>{zone}</p>
          </section>
          <section className="crm-home-side-box">
            <h2 className="crm-home-band">{t("home.quickActions")}</h2>
            <button type="button" onClick={records.reload} disabled={records.loading}>{t("agenda.calendar.refresh")}</button>
          </section>
        </aside>
        <section className="crm-home-center">
          <h1 className="crm-home-band">{t("nav.agenda")}<span aria-hidden="true"> / {viewLabel}</span></h1>
          <div className="crm-home-content crm-agenda-content">
            <div className="crm-agenda-filters" aria-label={label("Calendar filters", "Filtri agenda")} role="group">
              <div className="crm-agenda-field">
                <span>{viewLabel}</span>
                <div className="crm-agenda-period">
                  <strong aria-live="polite">{title}</strong>
                  <button type="button" aria-label={t("agenda.calendar.previousPeriod")} onClick={() => calendarRef.current?.getApi().prev()}><ChevronLeft aria-hidden="true" /></button>
                  <button type="button" onClick={() => calendarRef.current?.getApi().gotoDate(today)}>{t("agenda.calendar.today")}</button>
                  <button type="button" aria-label={t("agenda.calendar.nextPeriod")} onClick={() => calendarRef.current?.getApi().next()}><ChevronRight aria-hidden="true" /></button>
                </div>
              </div>
              <label className="crm-agenda-field"><span>{label("View", "Vista")}</span>
                <select value={view} onChange={(event) => changeView(event.target.value as View)}>
                  {views.map(([id, key]) => <option key={id} value={id}>{t(key)}</option>)}
                </select>
              </label>
              <div className="crm-agenda-field crm-agenda-customer">
                <CustomerPicker id="calendar-customer-filter" value={customerFilter} onChange={setCustomerFilter} />
              </div>
              <label className="crm-agenda-field"><span>{t("common.status")}</span>
                <select aria-label={t("agenda.filter.statusAria")} value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">{t("agenda.filter.allOutcomes")}</option>
                  {Object.keys(colors).map((value) => <option key={value} value={value}>{t("status." + value)}</option>)}
                </select>
              </label>
            </div>
            {(records.error || error) && <p role="alert">{translateError(records.error || error)}</p>}
            {records.loading && <span className="sr-only" role="status">{t("agenda.calendar.loading")}</span>}
            <div className="crm-agenda-grid" aria-label={t("agenda.calendar.workspaceTitle")}>{grid}</div>
            <div className="crm-agenda-summary" aria-live="polite">
              <strong>{label("Selection", "Selezione")}: </strong>{selectedMeta || t("common.dash")}
              {selected?.customer && <Link to={`/customers/${selected.customer.id}`}>{label("Open customer", "Apri cliente")}</Link>}
            </div>
            <div className="crm-agenda-legend">
              {Object.keys(colors).map((value) => <span className={`crm-agenda-event-${value}`} key={value}>{t("status." + value)}</span>)}
            </div>
          </div>
        </section>
        <aside className="crm-home-actions crm-agenda-actions" aria-label={t("desktop.actions")}>
          <h2 className="crm-home-band">{t("desktop.actions")}</h2>
          {canCreate && <button type="button" onClick={startNew}><Plus aria-hidden="true" />{t("agenda.calendar.new")}</button>}
          {canEdit && <button type="button" disabled={selected?.status !== "scheduled" || busy} onClick={() => { if (selected) void open(selected.id); }}><Pencil aria-hidden="true" />{t("common.edit")}</button>}
          {canCancel && <button type="button" disabled={selected?.status !== "scheduled" || busy} onClick={() => { if (selected) void open(selected.id, "cancelled"); }}><XCircle aria-hidden="true" />{t("common.cancel")}</button>}
          <button type="button" onClick={records.reload} disabled={records.loading}><RefreshCw aria-hidden="true" />{t("common.refresh")}</button>
          {exportAction}
        </aside>
      </div>
      {dialog}
    </div>;
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-muted/20 p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("agenda.calendar.previousPeriod")}
            onClick={() => calendarRef.current?.getApi().prev()}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t("agenda.calendar.nextPeriod")}
            onClick={() => calendarRef.current?.getApi().next()}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            onClick={() => calendarRef.current?.getApi().gotoDate(today)}
          >
            {t("agenda.calendar.today")}
          </Button>
        </div>
        <div className="min-w-44 flex-1 text-center sm:text-left">
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <CalendarDays className="size-4 text-primary" />
            <h2 className="text-lg font-semibold">{title}</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("agenda.calendar.zoneHint", { zone })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["dayGridMonth", "agenda.view.month"],
              ["timeGridWeek", "agenda.view.week"],
              ["timeGridDay", "agenda.view.day"],
            ] as [View, string][]
          ).map(([value, label]) => (
            <Button
              key={value}
              variant={view === value ? "default" : "outline"}
              onClick={() => changeView(value)}
            >
              {t(label)}
            </Button>
          ))}
          {canWrite && (
            <Button onClick={() => setEditor({ date: today })}>
              {t("agenda.calendar.new")}
            </Button>
          )}
        </div>
      </div>
      {!customerId && (
        <div className="mb-4 max-w-xl rounded-lg border bg-background p-3">
          <CustomerPicker
            id="calendar-customer-filter"
            value={customerFilter}
            onChange={setCustomerFilter}
          />
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border bg-background p-3">
        <select
          aria-label={t("agenda.filter.statusAria")}
          className="h-9 rounded-md border bg-background px-3"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{t("agenda.filter.allOutcomes")}</option>
          {Object.keys(colors).map((s) => (
            <option key={s} value={s}>
              {t("status." + s)}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={records.loading}
          onClick={records.reload}
        >
          {t("agenda.calendar.refresh")}
        </Button>
        {records.loading && (
          <span role="status" className="text-sm text-muted-foreground">{t("agenda.calendar.loading")}</span>
        )}
        {Object.entries(colors).map(([name, color]) => (
          <span key={name} className="rounded-full border bg-muted/30 px-2 py-1 text-xs font-medium">
            <span style={{ color }}>●</span> {t("status." + name)}
          </span>
        ))}
      </div>
      {(records.error || error) && (
        <p role="alert" className="text-destructive mb-3">
          {translateError(records.error || error)}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border bg-background p-2 sm:p-3">{grid}</div>
      {dialog}
    </>
  );
}
