import "./customer-desktop.css";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, LoaderCircle, Plus, Search, UserRoundCheck, Users } from "lucide-react";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Customer, ResourcePage } from "../../../../contracts/customers";
import CustomerDetails from "./CustomerDetails";
import CustomerForm from "./CustomerForm";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";

/**
 * Fast selection using the same active-customer query as the dropdown.
 * The full customer list with filters remains available at /customers.
 */
export default function CustomerWorkspace() {
  const { user } = useSession();
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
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
    setSearch("");
    setSearchFocused(false);
  };

  return (
    <div className="crm-customer-surface crm-customer-workspace space-y-6">
      <div className="crm-customer-title flex flex-wrap items-start justify-between gap-4">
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
          <div className="max-w-2xl">
            <div className="min-w-0 flex-1">
              <Label htmlFor="workspace-customer-search">{t("customers.searchLabel")}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="workspace-customer-search"
                  className="pl-9"
                  placeholder={t("customers.searchPlaceholder")}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
                />
                {searchFocused && search.trim().length >= 2 && <div role="listbox" aria-label={t("customers.workspaceChoose")} className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-md">
                  {customers.loading && <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{t("customers.loading")}</p>}
                  {customers.error && <p role="alert" className="px-3 py-3 text-sm text-destructive">{customers.error}</p>}
                  {!customers.loading && !customers.error && !customers.data?.data.length && <p className="px-3 py-3 text-sm text-muted-foreground">{t("customers.workspaceNoResults")}</p>}
                  {customers.data?.data.map((customer) => {
                    const active = customer.id === selectedId;
                    return <button key={customer.id} type="button" role="option" aria-selected={active} className="flex w-full items-start gap-3 rounded-sm px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-accent focus:bg-accent" onMouseDown={(event) => event.preventDefault()} onClick={() => select(customer)}>
                      <Check className={active ? "mt-0.5 size-4 shrink-0 text-primary" : "mt-0.5 size-4 shrink-0 opacity-0"} />
                      <span className="min-w-0"><span className="block font-medium">{customer.first_name} {customer.last_name}</span><span className="block truncate text-xs text-muted-foreground">{customer.email || customer.phone || t("common.notSupplied")}</span></span>
                    </button>;
                  })}
                </div>}
              </div>
              {displayedName && <p className="mt-2 text-sm text-muted-foreground">{t("customers.workspaceChoose")}: <span className="font-medium text-foreground">{displayedName}</span></p>}
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedId ? <CustomerDetails key={selectedId} customerId={selectedId} embedded /> : (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserRoundCheck className="size-4" />{t("desktop.customerSelection")}</CardTitle></CardHeader>
          <CardContent className="crm-customer-results">
            {customers.loading && <p role="status">{t("customers.loading")}</p>}
            {customers.error && <p role="alert">{customers.error}</p>}
            {!customers.loading && !customers.error && <>
              <p className="mb-2 text-muted-foreground">{t("customers.workspaceSelectHint")}</p>
              {customers.data?.data.length ? <Table>
                <TableHeader><TableRow>
                  <TableHead>{t("desktop.customerCode")}</TableHead>
                  <TableHead>{t("customers.field.last_name")}</TableHead>
                  <TableHead>{t("customers.field.first_name")}</TableHead>
                  <TableHead>{t("customers.field.city")}</TableHead>
                  <TableHead>{t("customers.field.phone")}</TableHead>
                  <TableHead>{t("desktop.actions")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>{customers.data.data.map((customer) => <TableRow key={customer.id}>
                  <TableCell>{customer.id}</TableCell>
                  <TableCell>{customer.last_name}</TableCell>
                  <TableCell>{customer.first_name}</TableCell>
                  <TableCell>{customer.city || "-"}</TableCell>
                  <TableCell>{customer.phone || "-"}</TableCell>
                  <TableCell><Button size="sm" variant="outline" type="button" aria-label={t("desktop.openCustomer", { name: customer.first_name + " " + customer.last_name })} onClick={() => select(customer)}>{t("desktop.open")}</Button></TableCell>
                </TableRow>)}</TableBody>
              </Table> : <p>{t("desktop.emptyResults")}</p>}
            </>}
          </CardContent>
        </Card>
      )}
      {creating && <CustomerForm onClose={() => setCreating(false)} onSaved={(customer) => { setCreating(false); select(customer); }} />}
    </div>
  );
}
