import { CrmLoading } from "@/components/ui/crm-loading";
import { api } from "@/auth/session";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import type { Customer, ResourcePage } from "../../../contracts/customers";
import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const MINIMUM_QUERY_LENGTH = 2;

export function CustomerQuickSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<{ term: string; customers: Customer[]; error: string } | null>(null);
  const term = query.trim();
  const current = response?.term === term ? response : null;
  const customers = current?.customers ?? [];
  const error = current?.error ?? "";
  const loading = term.length >= MINIMUM_QUERY_LENGTH && !current;
  const [open, setOpen] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    request.current?.abort();
    if (term.length < MINIMUM_QUERY_LENGTH) return;

    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          search: term,
          status: "active",
          page: "1",
          per_page: "6",
        });
        const response = await api.request<ResourcePage<Customer>>(
          "/customers?" + params,
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setResponse({ term, customers: response.data, error: "" });
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setResponse({ term, customers: [], error: cause instanceof Error ? cause.message : t("common.requestFailed") });
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, t]);

  const select = (customer: Customer) => {
    setQuery("");
    setResponse(null);
    setOpen(false);
    navigate("/customers/" + customer.id);
  };

  const showResults = open && query.trim().length >= MINIMUM_QUERY_LENGTH;

  return (
    <div className="crm-quick-search relative min-w-0 flex-1">
      <label className="crm-quick-search-label" htmlFor="customer-quick-search">
        {t("customers.quickSearchLabel")}
      </label>
      <Search className="crm-quick-search-icon pointer-events-none absolute text-muted-foreground" />
      <Input
        id="customer-quick-search"
        type="search"
        autoComplete="off"
        value={query}
        placeholder={t("desktop.quickSearchPlaceholder")}
        title={t("customers.searchPlaceholder")}
        className="h-9 bg-background pl-9 pr-9"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-busy={showResults && loading}
        aria-expanded={showResults}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          if (event.target.value.trim() !== term) setResponse(null);
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && customers.length === 1) {
            event.preventDefault();
            select(customers[0]);
          }
        }}
      />
      {query && (
        <button
          type="button"
          className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={t("common.cancel")}
          onClick={() => {
            setResponse(null);
            setQuery("");
            setOpen(false);
          }}
        >
          <X className="size-4" />
        </button>
      )}
      {showResults && (
        <div
          id={listId}
          role="listbox"
          className="crm-choice-picker absolute left-0 right-0 top-[calc(100%+0.35rem)] z-50 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {loading && <CrmLoading label={t("common.loading")} />}
          {!loading && error && <p role="alert" className="px-3 py-2 text-sm text-destructive">{error}</p>}
          {!loading && !error && customers.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted-foreground">{t("common.noResults")}</p>
          )}
          {!loading && !error && customers.map((customer) => (
            <button
              key={customer.id}
              type="button"
              role="option"
              className="flex w-full flex-col rounded-sm px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-accent focus:bg-accent"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(customer)}
            >
              <span className="font-medium">{customer.first_name} {customer.last_name}</span>
              <span className="text-xs text-muted-foreground">{customer.email || customer.phone || t("common.notSupplied")}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
