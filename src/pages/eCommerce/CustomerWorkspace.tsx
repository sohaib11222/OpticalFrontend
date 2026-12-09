import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronDown, LoaderCircle, Plus, Search, UserRoundCheck, Users } from "lucide-react";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Customer, ResourcePage } from "../../../../contracts/customers";
import CustomerDetails from "./CustomerDetails";
import CustomerForm from "./CustomerForm";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";

/**
 * Prototype-style customer landing area.  The full customer list stays at
 * /customers; this screen deliberately provides only fast search and choice.
 */
export default function CustomerWorkspace() {
  const { user } = useSession();
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedName, setSelectedName] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCustomerParam = Number(searchParams.get("customer"));
  const [selectedId, setSelectedId] = useState<number | undefined>(
    Number.isInteger(selectedCustomerParam) && selectedCustomerParam > 0 ? selectedCustomerParam : undefined,
  );
  const [creating, setCreating] = useState(false);
  const customers = useApiResource<ResourcePage<Customer>>(
    "/customers?" + new URLSearchParams({ search, status: "active", sort: "last_name", page: "1", per_page: "50" }),
  );
  const canCreate = user?.permissions.includes("customers.write") && user.permissions.includes("customers.create");
  const selectedFromResults = customers.data?.data.find((customer) => customer.id === selectedId);
  const displayedName = selectedName || (selectedFromResults ? `${selectedFromResults.first_name} ${selectedFromResults.last_name}` : "");

  const select = (customer: Customer) => {
    setSelectedId(customer.id);
    setSelectedName(`${customer.first_name} ${customer.last_name}`);
    setSearchParams({ customer: String(customer.id) });
    setPickerOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("nav.customers")}</h1>
          <p className="text-muted-foreground">{t("customers.workspaceSubtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OperationsWorkspace module="output-customers" compact />
          <Button variant="outline" asChild><Link to="/customers">{t("nav.customerList")}</Link></Button>
          {user?.permissions.includes("imports.read") && <Button variant="outline" asChild><Link to="/customer-imports">{t("nav.customerImports")}</Link></Button>}
          {canCreate && <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("customers.new")}</Button>}
        </div>
      </div>

      <Card>
        <CardHeader className="border-b pb-4">
          <CardTitle className="flex items-center gap-2"><Users className="size-5" />{t("customers.workspaceSearchTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Label htmlFor="workspace-customer-search">{t("customers.searchLabel")}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input
                  id="workspace-customer-search"
                  className="pl-9"
                  placeholder={t("customers.searchPlaceholder")}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={pickerOpen}
                  aria-label={t("customers.workspaceChoose")}
                  className="w-full justify-between sm:w-72"
                >
                  <span className="truncate">{displayedName || (selectedId ? t("customers.pickerNumber", { value: selectedId }) : t("customers.workspaceChoose"))}</span>
                  <ChevronDown className="ml-2 size-4 shrink-0 opacity-60" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-1">
                <div role="listbox" aria-label={t("customers.workspaceChoose")} className="max-h-80 overflow-y-auto">
                  {customers.loading && <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{t("customers.loading")}</p>}
                  {customers.error && <p role="alert" className="px-3 py-3 text-sm text-destructive">{customers.error}</p>}
                  {!customers.loading && !customers.error && !customers.data?.data.length && <p className="px-3 py-3 text-sm text-muted-foreground">{t("customers.workspaceNoResults")}</p>}
                  {customers.data?.data.map((customer) => {
                    const active = customer.id === selectedId;
                    return (
                      <button
                        key={customer.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className="flex w-full items-start gap-3 rounded-sm px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-accent focus:bg-accent"
                        onClick={() => select(customer)}
                      >
                        <Check className={active ? "mt-0.5 size-4 shrink-0 text-primary" : "mt-0.5 size-4 shrink-0 opacity-0"} />
                        <span className="min-w-0">
                          <span className="block font-medium">{customer.first_name} {customer.last_name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{customer.email || customer.phone || t("common.notSupplied")}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </CardContent>
      </Card>

      {selectedId ? <CustomerDetails key={selectedId} customerId={selectedId} embedded /> : (
        <Card className="border-dashed"><CardContent className="flex min-h-32 items-center justify-center gap-3 pt-6 text-muted-foreground"><UserRoundCheck className="size-5" />{t("customers.workspaceSelectHint")}</CardContent></Card>
      )}
      {creating && <CustomerForm onClose={() => setCreating(false)} onSaved={(customer) => { setCreating(false); select(customer); }} />}
    </div>
  );
}
