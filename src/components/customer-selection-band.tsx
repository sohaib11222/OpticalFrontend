import { CrmLoading } from "@/components/ui/crm-loading";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, useSession } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import CustomerForm from "@/pages/eCommerce/CustomerForm";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import type { Customer, ResourcePage } from "../../../contracts/customers";
import "./customer-selection-band.css";

const MAX_RESULTS = "25";
type Matches = { term: string; data: Customer[]; error?: string };

function nameOf(customer: Customer) {
  return [customer.first_name, customer.last_name].filter(Boolean).join(" ");
}

/** One active-customer picker. The separate directory keeps its bulk tools,
 * filters, and archived-record access without duplicating them here. */
export function CustomerSelectionBand() {
  const { user } = useSession();
  const { t, translateError } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const titleId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [response, setResponse] = useState<Matches | null>(null);
  const [creating, setCreating] = useState(false);
  const term = query.trim();
  const current = response?.term === term ? response : null;
  const matches = current?.data ?? [];
  const selectedId = Number(searchParams.get("customer"));
  const canCreate = !!user?.permissions.includes("customers.write") && user.permissions.includes("customers.create");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ search: term, status: "active", sort: "last_name", page: "1", per_page: MAX_RESULTS });
        const result = await api.request<ResourcePage<Customer>>("/customers?" + params, { signal: controller.signal });
        if (!controller.signal.aborted) setResponse({ term, data: result.data });
      } catch (cause) {
        if (!controller.signal.aborted) {
          setResponse({ term, data: [], error: cause instanceof Error ? cause.message : t("common.requestFailed") });
        }
      }
    }, term ? 180 : 0);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [open, term, t]);

  const activeIndex = matches.length ? Math.min(highlighted, matches.length - 1) : -1;
  const activeCustomer = matches[activeIndex];
  const optionId = (customer: Customer) => listId + "-" + customer.id;

  useEffect(() => {
    if (open && activeCustomer) {
      document.getElementById(listId + "-" + activeCustomer.id)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, activeCustomer, listId]);

  function select(customer: Customer) {
    setQuery("");
    setResponse(null);
    setOpen(false);
    setHighlighted(-1);
    setSearchParams({ customer: String(customer.id) });
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) { setOpen(true); setHighlighted(event.key === "ArrowDown" ? 0 : Math.max(0, matches.length - 1)); return; }
      if (matches.length) {
        const next = activeIndex < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
          : Math.max(0, Math.min(matches.length - 1, activeIndex + (event.key === "ArrowDown" ? 1 : -1)));
        setHighlighted(next);
      }
    } else if (event.key === "Enter" && open && (activeCustomer || matches.length === 1)) {
      event.preventDefault();
      select(activeCustomer ?? matches[0]);
    }
  }

  return (
    <section className="crm-customer-selection-band" data-customer-selection aria-labelledby={titleId}>
      <h1 id={titleId} className="crm-customer-selection-heading">{t("customers.workspaceSearchTitle")}</h1>
      <div className="crm-customer-selection-picker">
        <label htmlFor="workspace-customer-search" className="sr-only">{t("customers.searchLabel")}</label>
        <Search size={14} className="crm-customer-selection-icon" aria-hidden />
        <input
          id="workspace-customer-search"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeCustomer ? optionId(activeCustomer) : undefined}
          autoComplete="off"
          maxLength={150}
          value={query}
          placeholder={t("customers.searchPlaceholder")}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={keyboard}
          onChange={(event) => {
            const next = event.target.value;
            // Do not show stale options while the query is changing.
            if (next.trim() !== term) setResponse(null);
            setQuery(next);
            setHighlighted(-1);
            setOpen(true);
          }}
        />
        {open && (
          <div className="crm-customer-selection-popup">
            <div className="crm-customer-selection-columns" aria-hidden>
              <span>{t("desktop.customerCode")}</span><span>{t("nav.customers")}</span>
              <span>{t("customers.field.city")}</span><span>{t("customers.field.phone")}</span>
            </div>
            <div className="crm-customer-selection-options" id={listId} role="listbox" aria-label={t("customers.workspaceChoose")} aria-busy={!current}>
              {matches.map((customer, index) => (
                <button
                  id={optionId(customer)}
                  key={customer.id}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-label={nameOf(customer)}
                  aria-selected={customer.id === selectedId}
                  data-highlighted={index === activeIndex ? "true" : undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(customer)}
                >
                  <span>{customer.id}</span><span>{nameOf(customer)}</span><span>{customer.city || "-"}</span><span>{customer.phone || "-"}</span>
                </button>
              ))}
            </div>
            {!current && <CrmLoading label={t("customers.loading")} />}
            {current?.error && <div className="crm-customer-selection-message" role="alert">{translateError(current.error)}</div>}
            {current && !current.error && matches.length === 0 && (
              <div className="crm-customer-selection-message" role="status">{t("customers.workspaceNoResults")}</div>
            )}
          </div>
        )}
      </div>
      <div className="crm-customer-selection-actions">
        <OperationsWorkspace module="output-customers" compact />
        {canCreate && <Button type="button" size="sm" onClick={() => setCreating(true)}><Plus size={15} />{t("customers.new")}</Button>}
      </div>
      {creating && (
        <CustomerForm
          onClose={() => setCreating(false)}
          onSaved={(customer) => { setCreating(false); select(customer); }}
        />
      )}
    </section>
  );
}
