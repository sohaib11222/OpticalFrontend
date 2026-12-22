import { CrmLoading } from "@/components/ui/crm-loading";
import { useTranslation } from "@/i18n";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/auth/session";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Country, Municipality } from "../../../contracts/customers";

type Kind = "country" | "municipality";
type Option = Country | Municipality;

function description(kind: Kind, option: Option) {
  return kind === "country"
    ? (option as Country).code
    : [(option as Municipality).province_code, (option as Municipality).region_name]
        .filter(Boolean)
        .join(" · ");
}

function key(kind: Kind, option: Option) {
  return kind === "country" ? (option as Country).code : String((option as Municipality).id);
}

function label(option: Option) {
  return option.name;
}

/** Server-backed selector for global territory reference records. */
export function TerritoryAutocomplete({
  kind,
  label: fieldLabel,
  value,
  initial,
  synchronizeInitial = false,
  onChange,
  onSelected,
  countryCode,
  loadAllOnOpen = false,
  placeholder,
  emptyMessage = "No matching options.",
  loadErrorMessage = "Unable to load options. Check the territory reference data.",
  disabled,
}: {
  kind: Kind;
  label: string;
  value: string | number | null | undefined;
  initial?: string | null;
  synchronizeInitial?: boolean;
  onChange: (value: string | number | null) => void;
  /** Provides the selected record when related profile fields need updating. */
  onSelected?: (option: Option | null) => void;
  /** Country that scopes a municipality request. */
  countryCode?: string | null;
  /** Browse the full list when opening a populated selector. */
  loadAllOnOpen?: boolean;
  placeholder?: string;
  emptyMessage?: string;
  loadErrorMessage?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => initial || "");
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (synchronizeInitial && !open) setText(initial || "");
  }, [synchronizeInitial, initial, open]);
  const [response, setResponse] = useState<{ path: string; options: Option[]; error: boolean } | null>(null);
  const query = loadAllOnOpen && initial && text === initial ? "" : text.trim();
  const params = new URLSearchParams({ query, limit: "12" });
  if (countryCode) params.set("country", countryCode);
  const path = "/territories/" + (kind === "country" ? "countries" : "municipalities") + "?" + params;
  const current = response?.path === path ? response : null;
  const loading = open && !current;
  const loadFailed = current?.error ?? false;
  const show = () => {
    if (!open) setResponse(null);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    // Opening the control intentionally loads an initial short list.  This
    // matches the source workflow: staff can browse a place list, then narrow
    // it by typing, instead of having to enter two characters before a list
    // appears.
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api.request<{ data: Option[] }>(path, { signal: controller.signal })
        .then(({ data: options }) => {
          if (!controller.signal.aborted) setResponse({ path, options, error: false });
        })
        .catch(() => {
          if (!controller.signal.aborted) setResponse({ path, options: [], error: true });
        });
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, path]);

  const visibleOptions = open ? current?.options ?? [] : [];

  const id = "territory-" + kind + "-" + fieldLabel.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="relative space-y-1">
      <Label htmlFor={id}>{fieldLabel}</Label>
      <div className="relative">
        <Input
          id={id}
          value={text}
          disabled={disabled}
          autoComplete="off"
          onFocus={show}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onChange={(event) => {
            if (event.target.value.trim() !== query) setResponse(null);
            setText(event.target.value);
            onChange(null);
            onSelected?.(null);
            setOpen(true);
          }}
          placeholder={placeholder ?? (kind === "country" ? "Search country" : "Search municipality or province")}
          className="pr-9"
          role="combobox"
          aria-busy={loading}
          aria-expanded={open}
          aria-controls={id + "-options"}
          aria-autocomplete="list"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={kind === "country" ? "Show countries" : "Show municipalities"}
          disabled={disabled}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground disabled:pointer-events-none"
          onMouseDown={(event) => event.preventDefault()}
          // Never toggle here.  A focused input has already opened its list,
          // and toggling could close it immediately when staff click the
          // visible chevron to browse countries/municipalities.
          onClick={show}
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <ul
          id={id + "-options"}
          role="listbox"
          className="crm-choice-picker absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {loading && <li role="presentation"><CrmLoading label={t("common.loading")} /></li>}
          {!loading && loadFailed && <li role="presentation"><span role="alert" className="px-3 py-2 text-sm text-destructive">{loadErrorMessage}</span></li>}
          {!loading && !loadFailed && visibleOptions.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{emptyMessage}</li>}
          {!loading && !loadFailed && visibleOptions.map((option) => (
            <li key={key(kind, option)} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={String(value ?? "") === key(kind, option)}
                className="w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-accent"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setText(label(option));
                  onChange(kind === "country" ? (option as Country).code : (option as Municipality).id);
                  onSelected?.(option);
                  setResponse(null);
                  setOpen(false);
                }}
              >
                <span className="block font-medium">{label(option)}</span>
                <span className="block text-xs text-muted-foreground">{description(kind, option)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
